import { db } from './db'
import { exercise } from './domain/exercises'
import { CALIBRATION_SESSIONS } from './domain/calibrate'
import { afterCare, afterDeload, afterMorningCheck, initialState, nextTarget, onGrid } from './domain/overload'
import { currentCarePhase, day, isCareDay } from './domain/program'
import { effectiveLoad } from './domain/equipment'
import { mainLifts, SHORT_WARMUP_SEC, TRANSITION_SEC, SUPERSET_SWITCH_SEC } from './domain/timefit'
import type { ProgressState, SessionPlan, SetLog, Settings, Slot } from './domain/types'

export type Step =
  | { kind: 'work'; block: number; round: number; item: number; slot: Slot; rounds: number }
  | { kind: 'warmup'; block: number; slot: Slot; pct: number; reps: number; index: number; of: number }
  | { kind: 'rest'; sec: number; reason: 'set' | 'switch' | 'transition' | 'warmup' | 'walk' }

export const WARMUP_REST_SEC = 45

/** Lifts with an external weight to find (bodyweight lifts, even with a vest or backpack, start from your own weight). */
const loaded = (id: string) => !exercise(id).load.startsWith('bodyweight')

/** Ramp-up sets before the day's main lifts (loaded lifts only). */
export function warmupsFor(plan: SessionPlan, exerciseId: string): { pct: number; reps: number }[] {
  const main = mainLifts({ ...day(plan.dayId), slots: plan.blocks.flatMap((b) => b.items) })
  if (!main.includes(exerciseId) || !loaded(exerciseId)) return []
  const short = plan.warmupSec <= SHORT_WARMUP_SEC
  const firstLoaded = main.find(loaded)
  if (exerciseId === firstLoaded && !short) return [{ pct: 0.5, reps: 8 }, { pct: 0.75, reps: 4 }]
  return [{ pct: 0.6, reps: 5 }]
}

export function buildSteps(plan: SessionPlan): Step[] {
  const steps: Step[] = []
  if (plan.walkSec) steps.push({ kind: 'rest', sec: plan.walkSec, reason: 'walk' })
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
        else if (bi < plan.blocks.length - 1) steps.push({ kind: 'rest', sec: plan.transitionSec ?? TRANSITION_SEC, reason: 'transition' })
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
  /** Rest left (ms) while the rest timer is paused; null or missing while it runs. */
  restPausedMs?: number | null
  logs: SetLog[]
  loads: Record<string, number>
  goals: Record<string, number[]>
  /** Lifts whose weight is still being found (fewer than 2 sessions logged). */
  calibrating: string[]
  /** Last between-set adjustment message, shown on the rest screen. */
  notice?: string
  /** History depth of the screen the workout was started from, to return there when done. */
  startIdx?: number
  /** All steps done or ended early; the summary is showing. */
  finished?: boolean
  /** Micro weights per handle this workout's PowerBlock weights were fitted to (missing on workouts saved before that). */
  handles?: number | null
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
  const t = (await db.progress.get(slot.exerciseId)) ?? initialState(slot, settings)
  return { ...t, load: onGrid(slot.exerciseId, settings, t.load) }
}

export async function startSession(plan: SessionPlan, settings: Settings): Promise<ActiveSession> {
  const sessionId = (await db.sessions.add({ dayId: plan.dayId, startedAt: Date.now(), plan })) as number
  const loads: Record<string, number> = {}
  const goals: Record<string, number[]> = {}
  const calibrating: string[] = []
  for (const b of plan.blocks) for (const s of b.items) {
    const t = await targetFor(s, settings)
    loads[s.exerciseId] = t.load
    if ((t.sessions ?? 0) < CALIBRATION_SESSIONS && loaded(s.exerciseId) && !isWarmupOnly(plan.dayId)) calibrating.push(s.exerciseId)
    goals[s.exerciseId] = Array.from({ length: s.sets }, (_, i) => t.repGoal[i] ?? t.repGoal[t.repGoal.length - 1] ?? s.repMin)
  }
  const a: ActiveSession = { sessionId, plan, steps: buildSteps(plan), idx: 0, startedAt: Date.now(), restEndsAt: null, logs: [], loads, goals, calibrating }
  saveActive(a)
  return a
}

/** Warm-up routines: logged, but they never move weights. */
export const isWarmupOnly = (dayId: string) => dayId === 'care-foosball'

export interface PainEntry {
  at: number
  pain: number
  dayId: string
  /** 'after' = rated right after the session; 'morning' = how the elbow feels the next morning. */
  when?: 'after' | 'morning'
  sessionId?: number
}

export async function painLog(): Promise<PainEntry[]> {
  return ((await db.kv.get('painLog'))?.value as PainEntry[] | undefined) ?? []
}

export async function finishSession(a: ActiveSession, settings: Settings, pain?: number) {
  const t = day(a.plan.dayId)
  const care = isCareDay(a.plan.dayId)
  try { localStorage.removeItem(`day:${new Date().getFullYear()}-${new Date().getMonth() + 1}-${new Date().getDate()}`) } catch { /* ignore */ }
  await db.transaction('rw', [db.sessions, db.sets, db.progress, db.carry, db.kv], async () => {
    if (pain != null) await db.kv.put({ key: 'painLog', value: [...(await painLog()), { at: Date.now(), pain, dayId: a.plan.dayId, when: 'after', sessionId: a.sessionId }].slice(-200) })
    if (a.logs.length) await db.sets.bulkAdd(a.logs)
    await db.sessions.update(a.sessionId, { endedAt: Date.now() })
    const done = new Set(a.logs.map((l) => l.exerciseId))
    // a warm-up is logged but never changes your training weights
    if (!isWarmupOnly(a.plan.dayId)) for (const b of a.plan.blocks) for (const slot of b.items) {
      if (!done.has(slot.exerciseId)) continue
      const logs = a.logs.filter((l) => l.exerciseId === slot.exerciseId)
      const prev = await targetFor(slot, settings)
      const next = care && pain != null ? afterCare(prev, slot, logs, settings, pain, currentCarePhase())
        : a.plan.cycle?.deload ? afterDeload(prev, logs) : nextTarget(prev, slot, logs, settings)
      await db.progress.put(next)
    }
    if (care) return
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

/** The latest care session that still waits for its next-morning elbow check (from yesterday evening on). */
export async function pendingMorningCheck(now = Date.now()): Promise<{ sessionId: number; at: number } | null> {
  const log = await painLog()
  const last = [...log].reverse().find((e) => isCareDay(e.dayId) && e.dayId !== 'care-foosball' && e.when !== 'morning')
  if (!last || last.sessionId == null) return null
  if (log.some((e) => e.when === 'morning' && e.sessionId === last.sessionId)) return null
  const startOfToday = new Date(now); startOfToday.setHours(0, 0, 0, 0)
  // only the morning after: not the same day, not days later
  if (last.at >= startOfToday.getTime() || last.at < startOfToday.getTime() - 86400000) return null
  return { sessionId: last.sessionId, at: last.at }
}

/**
 * Next-morning check. Soreness that shows up overnight counts too: 4–5 holds the care weights,
 * 6+ steps them back down from what was used.
 */
export async function applyMorningCheck(sessionId: number, pain: number, settings: Settings) {
  await db.transaction('rw', [db.sets, db.progress, db.kv, db.sessions], async () => {
    const row = await db.sessions.get(sessionId)
    await db.kv.put({ key: 'painLog', value: [...(await painLog()), { at: Date.now(), pain, dayId: row?.dayId ?? 'care-triceps', when: 'morning', sessionId }].slice(-200) })
    if (!row || pain < 4) return
    const logs = await db.sets.where('sessionId').equals(sessionId).toArray()
    for (const b of row.plan.blocks) for (const slot of b.items) {
      const ls = logs.filter((l) => l.exerciseId === slot.exerciseId)
      if (!ls.length) continue
      const cur = await targetFor(slot, settings)
      await db.progress.put(afterMorningCheck(cur, slot, Math.max(...ls.map((l) => l.load)), settings, pain))
    }
  })
}

/** After two weeks pain-free in a phase, suggest the next one; a flare suggests going back to Calm. */
export function carePhaseSuggestion(phase: Settings['carePhase'], since: number | null, log: PainEntry[], now = Date.now()):
  { to: Settings['carePhase']; why: string } | null {
  const recent = log.filter((e) => e.dayId === 'care-triceps' && e.at >= now - 14 * 86400000)
  if (phase !== 'calm' && recent.some((e) => e.pain >= 6)) return { to: 'calm', why: 'Pain hit 6 or more this fortnight. Calm settles it before you build again.' }
  const next: Record<string, Settings['carePhase'] | undefined> = { calm: 'build', build: 'speed', speed: 'maintain' }
  const to = next[phase]
  if (!to || since == null || now - since < 14 * 86400000) return null
  const inPhase = recent.filter((e) => e.at >= since)
  if (inPhase.length >= 4 && inPhase.every((e) => e.pain <= 2)) return { to, why: `Two weeks at ${inPhase.length > 5 ? 'no' : 'little'} pain in this phase.` }
  return null
}

export async function abandonSession(a: ActiveSession) {
  await db.sessions.delete(a.sessionId)
  saveActive(null)
}

export function exerciseName(id: string) {
  return exercise(id).name
}

/** Epley estimate, used for the progress chart. Pass the effective load (bar included). */
export function e1rm(load: number, reps: number) {
  return load * (1 + reps / 30)
}

/** Estimated one-rep max for a logged set, counting the bar's own weight. */
export function setE1rm(l: SetLog, settings: Settings) {
  return e1rm(effectiveLoad(exercise(l.exerciseId).load, settings, l.load), l.reps)
}

const startedBlocks = (a: ActiveSession): Set<number> =>
  new Set(a.steps.slice(0, a.idx).filter((s) => s.kind !== 'rest').map((s) => (s as { block: number }).block))

function nextBlock(a: ActiveSession): number | null {
  for (let i = a.idx; i < a.steps.length; i++) {
    const s = a.steps[i]
    if (s.kind !== 'rest') return s.block
  }
  return null
}

/** Exercises can be reordered only between blocks: never in the middle of an exercise's sets. */
export function canReorder(a: ActiveSession): boolean {
  const n = nextBlock(a)
  return n != null && !startedBlocks(a).has(n)
}

/** Blocks (by index) that haven't been started yet, in their current order. */
export function remainingBlocks(a: ActiveSession): number[] {
  const started = startedBlocks(a)
  return a.plan.blocks.map((_, i) => i).filter((i) => !started.has(i))
}

/** Make `block` the next one; started blocks keep their place, the rest keep their order. */
export function doNext(a: ActiveSession, block: number): ActiveSession {
  if (!canReorder(a)) return a
  const started = startedBlocks(a)
  const order = a.plan.blocks.map((_, i) => i)
  const done = order.filter((i) => started.has(i))
  const rest = order.filter((i) => !started.has(i) && i !== block)
  const blocks = [...done, block, ...rest].map((i) => a.plan.blocks[i])
  const plan = { ...a.plan, blocks }
  const steps = buildSteps(plan)
  const first = steps.findIndex((s) => s.kind !== 'rest' && s.block === done.length)
  const onRest = a.steps[a.idx]?.kind === 'rest'
  const idx = onRest && first > 0 ? first - 1 : first
  return { ...a, plan, steps, idx, restEndsAt: onRest && first > 0 ? a.restEndsAt : null, restPausedMs: onRest && first > 0 ? a.restPausedMs : null }
}
