import { exercise } from './exercises'
import { snapLoad, stepDown, stepUp } from './equipment'
import type { Settings, Slot } from './types'

export const CALIBRATION_SESSIONS = 2

/**
 * Between-set weight finder for a lift's first sessions, when the starting weight is a guess.
 * Way too easy (top of range, 3+ in reserve) -> two steps up; easy (top, 2 in reserve) -> one step;
 * too hard (below the range) -> one step down. Otherwise keep the weight.
 */
export function calibrate(load: number, slot: Slot, reps: number, rir: number, settings: Settings): { load: number; note?: string } {
  const ex = exercise(slot.exerciseId)
  if (ex.load === 'bodyweight') return { load }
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
