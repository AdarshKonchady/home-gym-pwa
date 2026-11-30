import { stepDown, stepUp, maxLoad } from './equipment'
import { exercise } from './exercises'
import type { ProgressState, Settings, SetLog, Slot } from './types'

export function initialState(slot: Slot, settings: Settings): ProgressState {
  const ex = exercise(slot.exerciseId)
  const start = Math.min(ex.startLoad, maxLoad(ex.load, settings))
  return {
    exerciseId: slot.exerciseId, load: start, repGoal: Array(slot.sets).fill(slot.repMin),
    stallCount: 0, topStreak: 0, lastTotalReps: 0, resets: 0,
  }
}

/** Highest rep ceiling the engine will stretch to once a lift is at its load cap. */
export function capRepCeiling(slot: Slot): number {
  return slot.repMax >= 15 ? 25 : 20
}

/**
 * Double progression. Reps climb inside the range; when every set hits the top with at least
 * 1 rep in reserve, load goes up one step and reps reset. Two stalled sessions -> ~10% reset.
 * Bars (5 kg jumps) need two top-of-range sessions in a row before adding load.
 * At the equipment cap, the rep ceiling stretches instead.
 */
export function nextTarget(prev: ProgressState, slot: Slot, logs: SetLog[], settings: Settings): ProgressState {
  if (logs.length === 0) return prev
  return { ...progress(prev, slot, logs, settings), sessions: (prev.sessions ?? 0) + 1 }
}

/** After a deload session: keep the weights, just count the session and clear stalls. */
export function afterDeload(prev: ProgressState, logs: SetLog[]): ProgressState {
  if (logs.length === 0) return prev
  return { ...prev, load: logs[0].load, stallCount: 0, sessions: (prev.sessions ?? 0) + 1, note: 'Deload done — back to normal next week' }
}

/** After a care session: pain decides whether weights move. 0–3 normal, 4–5 hold, 6+ one step lighter. */
export function afterCare(prev: ProgressState, slot: Slot, logs: SetLog[], settings: Settings, pain: number): ProgressState {
  if (logs.length === 0) return prev
  if (pain <= 3) return nextTarget(prev, slot, logs, settings)
  const ex = exercise(slot.exerciseId)
  const used = logs[0].load
  if (pain <= 5) return { ...prev, load: used, sessions: (prev.sessions ?? 0) + 1, note: 'Sore today — same weight next time' }
  return { ...prev, load: stepDown(ex.load, settings, used), stallCount: 0, sessions: (prev.sessions ?? 0) + 1,
    repGoal: logs.map(() => slot.repMin), note: ex.hold ? 'Painful — press at about 50% effort next time' : 'Painful — one step lighter next time' }
}

function progress(prev: ProgressState, slot: Slot, logs: SetLog[], settings: Settings): ProgressState {
  const ex = exercise(slot.exerciseId)
  if (ex.hold) {
    const secs = logs.map((l) => l.reps)
    const all = secs.every((x) => x >= slot.repMax)
    return { ...prev, load: 0, lastTotalReps: secs.reduce((a, b) => a + b, 0), stallCount: 0, topStreak: 0,
      repGoal: logs.map((l) => Math.min(slot.repMax, Math.max(slot.repMin, l.reps + 5))),
      note: all ? 'Full holds — press a little harder next time' : 'Add about 5 s per hold' }
  }
  const usedLoad = logs[0].load
  const reps = logs.map((l) => l.reps)
  const total = reps.reduce((a, b) => a + b, 0)
  const atCap = stepUp(ex.load, settings, usedLoad) === usedLoad && ex.load !== 'bodyweight'
  const ceiling = atCap || ex.load === 'bodyweight'
    ? Math.max(slot.repMax, Math.min(capRepCeiling(slot), Math.max(...prev.repGoal, slot.repMax)))
    : slot.repMax
  const allTop = logs.every((l) => l.reps >= ceiling && l.rir >= 1)
  const failedEarly = logs.slice(0, -1).some((l) => l.rir === 0) || logs.some((l) => l.reps < slot.repMin)
  const needsStreak = ex.load === 'bar' || ex.load === 'ezbar'
  const base: ProgressState = { ...prev, load: usedLoad, lastTotalReps: total, note: undefined }

  if (allTop) {
    const streak = prev.topStreak + 1
    if (needsStreak && streak < 2) {
      return { ...base, topStreak: streak, stallCount: 0, repGoal: logs.map(() => ceiling), note: 'Top of range — one more session like this adds plates' }
    }
    if (ex.load === 'bodyweight' || atCap) {
      const newCeiling = Math.min(capRepCeiling(slot), ceiling + 2)
      if (newCeiling > ceiling) {
        return { ...base, topStreak: 0, stallCount: 0, repGoal: logs.map(() => ceiling + 1), note: atCap ? 'At max weight — reps go up instead' : 'Add reps' }
      }
      return { ...base, topStreak: 0, stallCount: 0, repGoal: logs.map(() => ceiling), note: ex.load === 'bodyweight' ? 'Slow the lowering to 4 s or add load' : 'At max weight and reps — use a 4 s lowering or a harder variation' }
    }
    const up = stepUp(ex.load, settings, usedLoad)
    return { ...base, load: up, topStreak: 0, stallCount: 0, repGoal: logs.map(() => slot.repMin), note: `Up to the next weight` }
  }

  const improved = total > prev.lastTotalReps
  if (failedEarly && !improved) {
    const stalls = prev.stallCount + 1
    if (stalls >= 2) {
      let reset = usedLoad
      const goal = usedLoad * 0.9
      while (reset > goal && stepDown(ex.load, settings, reset) < reset) reset = stepDown(ex.load, settings, reset)
      return { ...base, load: reset, stallCount: 0, topStreak: 0, resets: prev.resets + 1, repGoal: logs.map(() => slot.repMin),
        note: prev.resets + 1 >= 2 ? 'Stalled again — consider a swap' : 'Stalled twice — lighter weight, build back up' }
    }
    return { ...base, stallCount: stalls, topStreak: 0, repGoal: reps.map((r) => Math.max(r, slot.repMin)), note: 'Repeat this weight' }
  }

  return {
    ...base, stallCount: improved ? 0 : prev.stallCount + 1, topStreak: 0,
    repGoal: reps.map((r, i) => (i === reps.indexOf(Math.min(...reps)) ? Math.min(ceiling, r + 1) : Math.min(ceiling, Math.max(r, slot.repMin)))),
    note: 'Same weight — beat a set by 1 rep',
  }
}
