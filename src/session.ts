import { db } from './db'
import { exercise } from './domain/exercises'
import { CALIBRATION_SESSIONS } from './domain/calibrate'
import { afterDeload, initialState, nextTarget } from './domain/overload'
import { day } from './domain/program'
import { mainLifts, SHORT_WARMUP_SEC, TRANSITION_SEC, SUPERSET_SWITCH_SEC } from './domain/timefit'
import type { ProgressState, SessionPlan, SetLog, Settings, Slot } from './domain/types'

export type Step =
  | { kind: 'work'; block: number; round: number; item: number; slot: Slot; rounds: number }
  | { kind: 'warmup'; block: number; slot: Slot; pct: number; reps: number; index: number; of: number }
  | { kind: 'rest'; sec: number; reason: 'set' | 'switch' | 'transition' | 'warmup' }

export const WARMUP_REST_SEC = 45

/** Ramp-up sets before the day's main lifts (loaded lifts only). */
export function warmupsFor(plan: SessionPlan, exerciseId: string): { pct: number; reps: number }[] {
  const main = mainLifts(day(plan.dayId))
  if (!main.includes(exerciseId) || exercise(exerciseId).load === 'bodyweight') return []
  const short = plan.warmupSec <= SHORT_WARMUP_SEC
  const firstLoaded = main.find((id) => exercise(id).load !== 'bodyweight')
  if (exerciseId === firstLoaded && !short) return [{ pct: 0.5, reps: 8 }, { pct: 0.75, reps: 4 }]
  return [{ pct: 0.6, reps: 5 }]
}

export function buildSteps(plan: SessionPlan): Step[] {
  const steps: Step[] = []
  plan.blocks.forEach((b, bi) => {
    for (const slot of b.items) {
      const ws = warmupsFor(plan, slot.exerciseId)
      ws.forEach((w, i) => {
        steps.push({ kind: 'warmup', block: bi, slot, pct: w.pct, reps: w.reps, index: i, of: ws.length })
        steps.push({ kind: 'rest', sec: WARMUP_REST_SEC, reason: 'warmup' })
      })
    }
    for (let r = 0; r < b.sets; r++) {
      b.items.forEach((slot, ii) => {
        steps.push({ kind: 'work', block: bi, round: r, item: ii, slot, rounds: b.sets })
        const lastItem = ii === b.items.length - 1
        if (!lastItem) steps.push({ kind: 'rest', sec: SUPERSET_SWITCH_SEC, reason: 'switch' })
        else if (r < b.sets - 1) steps.push({ kind: 'rest', sec: b.restSec, reason: 'set' })
        else if (bi < plan.blocks.length - 1) steps.push({ kind: 'rest', sec: TRANSITION_SEC, reason: 'transition' })
      })
    }
  })
  return steps
}

export interface ActiveSession {
  sessionId: number
  plan: SessionPlan
  steps: Step[]
  idx: number
  startedAt: number
  restEndsAt: number | null
  logs: SetLog[]
  loads: Record<string, number>
  goals: Record<string, number[]>
  /** Lifts whose weight is still being found (fewer than 2 sessions logged). */
  calibrating: string[]
  /** Last between-set adjustment message, shown on the rest screen. */
  notice?: string
}

const KEY = 'active-session'

export function loadActive(): ActiveSession | null {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as ActiveSession) : null
  } catch {
    return null
  }
}

export function saveActive(a: ActiveSession | null) {
  try {
    if (a) localStorage.setItem(KEY, JSON.stringify(a))
    else localStorage.removeItem(KEY)
  } catch {
    /* storage unavailable: session lives in memory only */
  }
}

export async function targetFor(slot: Slot, settings: Settings): Promise<ProgressState> {
  return (await db.progress.get(slot.exerciseId)) ?? initialState(slot, settings)
}

export async function startSession(plan: SessionPlan, settings: Settings): Promise<ActiveSession> {
  const sessionId = (await db.sessions.add({ dayId: plan.dayId, startedAt: Date.now(), plan })) as number
  const loads: Record<string, number> = {}
  const goals: Record<string, number[]> = {}
  const calibrating: string[] = []
  for (const b of plan.blocks) for (const s of b.items) {
    const t = await targetFor(s, settings)
    loads[s.exerciseId] = t.load
    if ((t.sessions ?? 0) < CALIBRATION_SESSIONS && exercise(s.exerciseId).load !== 'bodyweight') calibrating.push(s.exerciseId)
    goals[s.exerciseId] = Array.from({ length: s.sets }, (_, i) => t.repGoal[i] ?? t.repGoal[t.repGoal.length - 1] ?? s.repMin)
  }
  const a: ActiveSession = { sessionId, plan, steps: buildSteps(plan), idx: 0, startedAt: Date.now(), restEndsAt: null, logs: [], loads, goals, calibrating }
  saveActive(a)
  return a
}

export async function finishSession(a: ActiveSession, settings: Settings) {
  const t = day(a.plan.dayId)
  try { localStorage.removeItem(`day:${new Date().getFullYear()}-${new Date().getMonth() + 1}-${new Date().getDate()}`) } catch { /* ignore */ }
  await db.transaction('rw', [db.sessions, db.sets, db.progress, db.carry], async () => {
    if (a.logs.length) await db.sets.bulkAdd(a.logs)
    await db.sessions.update(a.sessionId, { endedAt: Date.now() })
    const done = new Set(a.logs.map((l) => l.exerciseId))
    for (const b of a.plan.blocks) for (const slot of b.items) {
      if (!done.has(slot.exerciseId)) continue
      const logs = a.logs.filter((l) => l.exerciseId === slot.exerciseId)
      const prev = await targetFor(slot, settings)
      await db.progress.put(a.plan.cycle?.deload ? afterDeload(prev, logs) : nextTarget(prev, slot, logs, settings))
    }
    // carried work that got done is cleared; newly deferred work is carried to the next same-group day
    const carried = await db.carry.where('group').equals(t.group).toArray()
    for (const c of carried) if (done.has(c.slot.exerciseId)) await db.carry.delete(c.id!)
    for (const slot of a.plan.deferred) {
      if (!carried.some((c) => c.slot.exerciseId === slot.exerciseId)) {
        await db.carry.add({ group: t.group === 'upper' ? 'upper' : 'lower', slot: { ...slot, sets: Math.min(slot.sets, 2) }, createdAt: Date.now() })
      }
    }
  })
  saveActive(null)
}

export async function abandonSession(a: ActiveSession) {
  await db.sessions.delete(a.sessionId)
  saveActive(null)
}

export function exerciseName(id: string) {
  return exercise(id).name
}

/** Epley estimate, used for the progress chart. */
export function e1rm(load: number, reps: number) {
  return load * (1 + reps / 30)
}
