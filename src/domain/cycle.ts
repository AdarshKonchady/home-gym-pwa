import { exercise } from './exercises'
import { DELOAD_EVERY_WEEKS } from './program'
import { mainLifts } from './timefit'
import type { CycleInfo, DayTemplate } from './types'

const WEEK_MS = 7 * 24 * 3600 * 1000
export const MAX_SETS = 5

/** Monday 00:00 of the week containing `t`. */
export function mondayOf(t: number): number {
  const d = new Date(t)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d.getTime()
}

/**
 * Where we are in the 6-week block. Weeks 1–2 base volume, 3–4 +1 set on the main lifts,
 * 5 +1 more on the first isolation lift, week 6 deload. `deloadNow` forces a deload this week.
 */
export function cycleInfo(programStart: number | null, now: number, deloadNow = false): CycleInfo {
  const start = programStart == null ? mondayOf(now) : mondayOf(programStart)
  const week = Math.floor((mondayOf(now) - start) / WEEK_MS) + 1
  const weekInBlock = ((week - 1) % DELOAD_EVERY_WEEKS) + 1
  const deload = deloadNow || weekInBlock === DELOAD_EVERY_WEEKS
  const rampLevel = deload ? 0 : weekInBlock >= 5 ? 2 : weekInBlock >= 3 ? 1 : 0
  return { week, weekInBlock, deload, rampLevel }
}

/**
 * Apply this week's volume to a day: ramp sets on lifts that are still progressing,
 * or halve every lift's sets in a deload week.
 */
export function applyCycle(t: DayTemplate, c: CycleInfo, stalled: Set<string> = new Set()): DayTemplate {
  if (c.deload) {
    return { ...t, slots: t.slots.map((s) => ({ ...s, sets: Math.max(1, Math.ceil(s.sets / 2)) })), extras: [] }
  }
  if (c.rampLevel === 0) return t
  const main = mainLifts(t)
  const firstIso = t.slots.find((s) => exercise(s.exerciseId).kind === 'isolation')?.exerciseId
  const bump = new Set(main)
  if (c.rampLevel >= 2 && firstIso) bump.add(firstIso)
  return {
    ...t,
    slots: t.slots.map((s) => (bump.has(s.exerciseId) && !stalled.has(s.exerciseId) ? { ...s, sets: Math.min(MAX_SETS, s.sets + 1) } : s)),
  }
}

export function cycleLabel(c: CycleInfo): string {
  if (c.deload) return 'Deload week · half the sets, leave 3–4 reps in reserve'
  if (c.rampLevel === 2) return `Week ${c.weekInBlock} of 6 · peak volume`
  if (c.rampLevel === 1) return `Week ${c.weekInBlock} of 6 · +1 set on main lifts`
  return `Week ${c.weekInBlock} of 6`
}
