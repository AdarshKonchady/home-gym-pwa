import { exercise } from './exercises'
import { snapLoad, stepDown, stepUp } from './equipment'
import { bigJump } from './overload'
import type { Settings, Slot } from './types'

export const CALIBRATION_SESSIONS = 2

/**
 * Between-set weight finder for a lift's first sessions, when the starting weight is a guess.
 * Way too easy (top of range, 3+ in reserve) -> two steps up; easy (top, 2 in reserve) -> one step;
 * too hard (below the range) -> one step down. Otherwise keep the weight.
 * Small lifts whose next setting is a big jump go up at most one step, and only when way too easy.
 */
export function calibrate(load: number, slot: Slot, reps: number, rir: number, settings: Settings): { load: number; note?: string } {
  const ex = exercise(slot.exerciseId)
  if (ex.load === 'bodyweight' || ex.load === 'bodyweight-plus') return { load }
  const jump = bigJump(ex, settings, load)
  if (jump != null && reps >= slot.repMax && rir >= 2) {
    const next = stepUp(ex.load, settings, load)
    if (rir >= 3 && next > load) return { load: next, note: 'That was easy — weight up one step for the next set' }
    return { load, note: `Keep this weight and add reps — the next setting is ${Math.round(jump * 100)}% heavier` }
  }
  if (reps >= slot.repMax && rir >= 3) {
    const next = stepUp(ex.load, settings, stepUp(ex.load, settings, load))
    return next > load ? { load: next, note: 'That was easy — weight up two steps for the next set' } : { load }
  }
  if (reps >= slot.repMax && rir >= 2) {
    const next = stepUp(ex.load, settings, load)
    return next > load ? { load: next, note: 'Weight up one step for the next set' } : { load }
  }
  if (reps < slot.repMin) {
    const next = stepDown(ex.load, settings, load)
    return next < load ? { load: next, note: 'Too heavy — weight down one step for the next set' } : { load }
  }
  return { load: snapLoad(ex.load, settings, load) }
}
