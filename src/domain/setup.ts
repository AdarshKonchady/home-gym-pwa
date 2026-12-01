/**
 * When the weights have to be changed before a set: the PowerBlocks are one pair shared by every
 * dumbbell lift, and plates move between lifts on the same bar or handle. A set that needs a different
 * setting than the last time that equipment was used waits for the user to change it.
 */
import { exercise } from './exercises'
import { loadSteps, snapLoad } from './equipment'
import type { Exercise, SetLog, Settings, Slot } from './types'

type StepLike =
  | { kind: 'work'; round: number; slot: Slot }
  | { kind: 'warmup'; slot: Slot; pct: number }
  | { kind: 'rest' }

export type SetupKey = 'powerblock' | 'bar' | 'ezbar' | 'handle' | 'leg'

/** Which equipment holds the weight, or null when there's nothing to change. */
export function setupKey(ex: Pick<Exercise, 'load' | 'pattern'>, load: number): SetupKey | null {
  switch (ex.load) {
    case 'powerblock': case 'bar': case 'ezbar': case 'handle': case 'leg': return ex.load
    // a pull with extra weight holds one PowerBlock between the feet
    case 'bodyweight-plus': return load > 0 && ex.pattern !== 'push' ? 'powerblock' : null
    default: return null
  }
}

/** A warm-up weight: the heaviest setting at or under the share of the working weight, and lighter than it. */
export function warmLoadOf(ex: Exercise, pct: number, loads: Record<string, number>, s: Settings): number {
  const work = loads[ex.id] ?? ex.startLoad
  const below = loadSteps(ex.load, s).filter((v) => v <= work * pct + 1e-9 && v < work - 1e-9)
  return below.length ? below[below.length - 1] : snapLoad(ex.load, s, work * pct)
}

/** The weight a step uses (or used): the logged weight for a done set, else today's weight. */
function loadAt(st: StepLike, loads: Record<string, number>, logs: SetLog[], s: Settings): number | null {
  if (st.kind === 'rest') return null
  const ex = exercise(st.slot.exerciseId)
  if (st.kind === 'warmup') return warmLoadOf(ex, st.pct, loads, s)
  const log = logs.find((l) => l.exerciseId === ex.id && l.setIndex === st.round)
  return log ? log.load : loads[ex.id] ?? ex.startLoad
}

export interface SetupChange { key: SetupKey; from: number | null; to: number }

/** The change needed before step `idx`, or null when the equipment is already set right. */
export function setupChange(steps: StepLike[], idx: number, loads: Record<string, number>, logs: SetLog[], s: Settings): SetupChange | null {
  const st = steps[idx]
  if (!st || st.kind === 'rest') return null
  const to = loadAt(st, loads, logs, s)
  const key = to == null ? null : setupKey(exercise(st.slot.exerciseId), to)
  if (!key || to == null) return null
  for (let i = idx - 1; i >= 0; i--) {
    const p = steps[i]
    if (p.kind === 'rest') continue
    const was = loadAt(p, loads, logs, s)
    if (was == null || setupKey(exercise(p.slot.exerciseId), was) !== key) continue
    return was === to ? null : { key, from: was, to }
  }
  return { key, from: null, to }
}
