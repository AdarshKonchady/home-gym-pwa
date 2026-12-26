import { exercise } from './exercises'
import type { LegLevel, SessionPlan, SetLog, Slot } from './types'

const s = (exerciseId: string, sets: number, repMin: number, repMax: number, restSec: number, startLoad?: number): Slot =>
  ({ exerciseId, sets, repMin, repMax, restSec, ...(startLoad != null ? { startLoad } : {}) })

/**
 * Easier versions of the two legs days, for someone new to leg training. Easy is body weight only, so
 * nothing has to be gripped. Medium adds light dumbbells. Hard is the full program (Bulgarian split squats).
 */
const DAYS: Record<Exclude<LegLevel, 'hard'>, Record<string, { slots: Slot[]; bias: string }>> = {
  easy: {
    'lower-a': { bias: 'easy · body weight', slots: [s('sit-stand', 2, 8, 12, 90), s('bw-split-squat', 2, 6, 10, 90), s('glute-bridge', 2, 10, 15, 60), s('bw-calf-raise', 2, 12, 20, 45), s('dead-bug', 2, 6, 10, 45)] },
    'lower-b': { bias: 'easy · body weight', slots: [s('bw-squat', 2, 8, 12, 90), s('glute-bridge', 2, 10, 15, 60), s('bw-split-squat', 2, 6, 10, 90), s('bw-calf-raise', 2, 12, 20, 45), s('floor-leg-raise', 2, 6, 12, 45)] },
  },
  medium: {
    'lower-a': { bias: 'medium · light dumbbells', slots: [s('goblet-squat', 2, 8, 12, 90, 20), s('split-squat-floor', 2, 8, 10, 90, 5), s('db-rdl', 2, 8, 12, 90, 20), s('bw-calf-raise', 2, 15, 25, 45), s('dead-bug', 2, 8, 12, 45)] },
    'lower-b': { bias: 'medium · light dumbbells', slots: [s('step-up', 2, 8, 10, 90, 5), s('db-rdl', 2, 8, 12, 90, 20), s('goblet-squat', 2, 10, 15, 90, 20), s('calf-raise', 2, 12, 15, 45, 10), s('floor-leg-raise', 2, 8, 15, 45)] },
  },
}

export const LEG_LEVELS: { id: LegLevel; name: string; what: string }[] = [
  { id: 'easy', name: 'Easy', what: 'Body weight only, nothing to hold. Learn the moves and build a base.' },
  { id: 'medium', name: 'Medium', what: 'Light dumbbells. Both feet stay on the floor for split squats.' },
  { id: 'hard', name: 'Hard', what: 'The full program: Bulgarian split squats, single-leg work and heavier weights.' },
]
export const isLegLevel = (x: unknown): x is LegLevel => x === 'easy' || x === 'medium' || x === 'hard'
export const legLevelName = (l: LegLevel) => LEG_LEVELS.find((x) => x.id === l)!.name

/** The legs day at this level, or null when the full program applies. */
export function levelDay(id: string, level: LegLevel): { slots: Slot[]; bias: string } | null {
  return level === 'hard' ? null : DAYS[level][id] ?? null
}

export interface LegSession { plan: Pick<SessionPlan, 'level' | 'blocks'>; skipped?: string[]; logs: Pick<SetLog, 'exerciseId' | 'reps' | 'rir'>[] }

/** Every set done, at the top of its rep range, with two or more reps to spare. */
export function readyForMore(x: LegSession): boolean {
  if (x.skipped?.length) return false
  return x.plan.blocks.every((b) => b.items.every((slot) => {
    const logs = x.logs.filter((l) => l.exerciseId === slot.exerciseId)
    return logs.length >= slot.sets && logs.every((l) => l.reps >= slot.repMax && l.rir >= 2)
  }))
}

/** Two or more moves skipped, or a third of the sets short of the lowest rep target. */
export function wasTooHard(x: LegSession): boolean {
  if ((x.skipped?.length ?? 0) >= 2) return true
  const slots = x.plan.blocks.flatMap((b) => b.items)
  const short = x.logs.filter((l) => { const slot = slots.find((y) => y.exerciseId === l.exerciseId); return slot && !exercise(slot.exerciseId).hold && l.reps < slot.repMin }).length
  return x.logs.length > 0 && short / x.logs.length >= 1 / 3
}

const ORDER: LegLevel[] = ['easy', 'medium', 'hard']

/**
 * Whether to suggest another level. Up after two legs sessions in a row at this level with every set at the
 * top of its range and reps to spare; down after one that was clearly too much. `recent` is newest first.
 */
export function levelAdvice(level: LegLevel, recent: LegSession[]): { to: LegLevel; why: string } | null {
  const at = ORDER.indexOf(level)
  // workouts from before levels existed were the full program
  const here = (x: LegSession) => (x.plan.level ?? 'hard') === level
  if (recent[0] && here(recent[0]) && at > 0 && wasTooHard(recent[0])) return { to: ORDER[at - 1], why: 'Your last legs workout was a lot.' }
  if (at < 2 && recent.length >= 2 && recent.slice(0, 2).every((x) => here(x) && readyForMore(x))) return { to: ORDER[at + 1], why: 'Two legs workouts in a row with every set at the top and reps to spare.' }
  return null
}
