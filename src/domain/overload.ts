import { effectiveLoad, JUMP_LIMIT, nextJump, snapLoad, stepDown, stepUp, maxLoad } from './equipment'
import { exercise } from './exercises'
import type { CarePhase, Exercise, ProgressState, Settings, SetLog, Slot } from './types'

export function initialState(slot: Slot, settings: Settings): ProgressState {
  const ex = exercise(slot.exerciseId)
  const start = Math.min(slot.startLoad ?? ex.startLoad, maxLoad(ex.load, settings))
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

const WEEK_MS = 7 * 86400000

/**
 * After a care session: pain decides whether weights move. 0–3 normal, 4–5 hold, 6+ one step lighter.
 * In the Build phase a lift goes up one small step a week at most.
 */
export function afterCare(prev: ProgressState, slot: Slot, logs: SetLog[], settings: Settings, pain: number, phase: CarePhase = 'calm', now = Date.now()): ProgressState {
  if (logs.length === 0) return prev
  const ex = exercise(slot.exerciseId)
  const used = logs[0].load
  if (pain <= 3) {
    const next = nextTarget(prev, slot, logs, settings)
    if (next.load > used) {
      if (phase === 'build' && prev.lastUpAt != null && now - prev.lastUpAt < WEEK_MS) {
        return { ...next, load: used, repGoal: logs.map(() => slot.repMax), note: 'Build phase: one weight step a week at most — same weight' }
      }
      return { ...next, lastUpAt: now }
    }
    return next
  }
  if (pain <= 5) return { ...prev, load: used, sessions: (prev.sessions ?? 0) + 1, note: 'Sore today — same weight next time' }
  return { ...prev, load: stepDown(ex.load, settings, used), stallCount: 0, sessions: (prev.sessions ?? 0) + 1,
    repGoal: logs.map(() => slot.repMin), note: ex.hold ? 'Painful — press at about 50% effort next time' : 'Painful — one step lighter next time' }
}

/**
 * The next-morning check after a care session can only make the plan gentler:
 * 4–5 keeps the weight that was used, 6+ goes one step lighter than it.
 */
export function afterMorningCheck(cur: ProgressState, slot: Slot, used: number, settings: Settings, pain: number): ProgressState {
  if (pain <= 3) return cur
  const ex = exercise(slot.exerciseId)
  if (pain <= 5) return cur.load > used ? { ...cur, load: used, repGoal: cur.repGoal.map(() => slot.repMin), note: 'Sore next morning — same weight next time' } : cur
  const lighter = stepDown(ex.load, settings, used)
  return { ...cur, load: Math.min(cur.load, lighter), repGoal: cur.repGoal.map(() => slot.repMin), stallCount: 0,
    note: ex.hold ? 'Sore next morning — press at about 50% effort next time' : 'Sore next morning — one step lighter next time' }
}

/** A next weight more than this much heavier is too big a jump for a compound lift (10 lb steps with the micro weights left in). */
export const COMPOUND_JUMP_LIMIT = 0.25

/** Lifts whose next weight is a big relative jump build reps first. */
export function bigJump(ex: Exercise, settings: Settings, load: number): number | null {
  if (ex.hold || ex.load === 'bodyweight' || ex.load === 'bodyweight-plus') return null
  // compound lifts on bars keep their own two-session rule
  if (ex.kind !== 'isolation' && ex.load !== 'powerblock') return null
  const j = nextJump(ex.load, settings, load)
  const limit = ex.kind === 'isolation' ? JUMP_LIMIT : COMPOUND_JUMP_LIMIT
  return j > limit && Number.isFinite(j) ? j : null
}

/** The weight to use for a target: snapped to a setting the gear can make now (gear or micro weights may have changed). */
export function onGrid(exerciseId: string, settings: Settings, load: number): number {
  const ex = exercise(exerciseId)
  return ex.load === 'bodyweight' ? load : snapLoad(ex.load, settings, load)
}

const e1 = (load: number, reps: number) => load * (1 + reps / 30)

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
  const cap = capRepCeiling(slot)
  // weighted bodyweight moves add load, except triceps-heavy ones while triceps care is on
  const repsOnly = ex.load === 'bodyweight' || (ex.load === 'bodyweight-plus' && settings.care && ex.primary.includes('triceps'))
  const atCap = !repsOnly && stepUp(ex.load, settings, usedLoad) === usedLoad
  // a stretched rep ceiling (at the cap, reps-only, or building reps before a big jump) carries over in the rep goal
  const ceiling = Math.max(slot.repMax, Math.min(cap, Math.max(...prev.repGoal, slot.repMax)))
  const allTop = logs.every((l) => l.reps >= ceiling && l.rir >= 1)
  const failedEarly = logs.slice(0, -1).some((l) => l.rir === 0) || logs.some((l) => l.reps < slot.repMin)
  const base: ProgressState = { ...prev, load: usedLoad, lastTotalReps: total, note: undefined }

  if (allTop) {
    if (repsOnly || atCap) {
      const newCeiling = Math.min(cap, ceiling + 2)
      if (newCeiling > ceiling) {
        return { ...base, topStreak: 0, stallCount: 0, repGoal: logs.map(() => ceiling + 1), note: atCap ? 'At max weight — reps go up instead' : 'Add reps' }
      }
      return { ...base, topStreak: 0, stallCount: 0, repGoal: logs.map(() => ceiling), note: repsOnly ? 'Slow the lowering to 4 s' : 'At max weight and reps — use a 4 s lowering or a harder variation' }
    }
    const up = stepUp(ex.load, settings, usedLoad)
    const jump = bigJump(ex, settings, usedLoad)
    if (jump != null) {
      // reps first: climb toward the cap until the heavier weight is doable for the bottom of the range
      const eff = (x: number) => effectiveLoad(ex.load, settings, x)
      const ready = e1(eff(usedLoad), Math.min(...reps)) >= e1(eff(up), slot.repMin)
      if (!ready && ceiling < cap) {
        const next = cap - ceiling > 3 ? ceiling + 2 : cap
        return { ...base, topStreak: 0, stallCount: 0, repGoal: logs.map(() => next),
          note: `Reps first — the next weight is ${Math.round(jump * 100)}% heavier` }
      }
      return { ...base, load: up, topStreak: 0, stallCount: 0, repGoal: logs.map(() => slot.repMin), note: 'Up to the next weight' }
    }
    // bars with a modest jump: two top sessions in a row before adding plates
    const needsStreak = ex.load === 'bar' || ex.load === 'ezbar'
    const streak = prev.topStreak + 1
    if (needsStreak && streak < 2) {
      return { ...base, topStreak: streak, stallCount: 0, repGoal: logs.map(() => ceiling), note: 'Top of range — one more session like this adds plates' }
    }
    return { ...base, load: up, topStreak: 0, stallCount: 0, repGoal: logs.map(() => slot.repMin), note: ex.load === 'bodyweight-plus' && usedLoad === 0 ? 'Add weight — reps reset' : 'Up to the next weight' }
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
