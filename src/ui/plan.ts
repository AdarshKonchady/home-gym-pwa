import { useLiveQuery } from 'dexie-react-hooks'
import { useSyncExternalStore } from 'react'
import { db } from '../db'
import { applyCare, armsForGameNight, day, DAYS, isCareDay, isEdited, isExtraDay, isLegsDay, plannedDay, ROTATION, scheduleWeek, WEEK_LABELS } from '../domain/program'
import { swapInto, swappedDays, type SwapResult, type Week } from '../domain/focus'
import { applyCycle, cycleInfo, mondayOf } from '../domain/cycle'
import { fitSession, naturalMinutes, treadmillWalkSec } from '../domain/timefit'
import { hasGear } from '../domain/equipment'
import type { CycleInfo, SessionPlan, Settings, Slot } from '../domain/types'

export { applyCare }

const dateKey = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`

function read(key: string): string | null {
  try { return localStorage.getItem(key) } catch { return null }
}
function write(key: string, v: string | null) {
  try { if (v == null) localStorage.removeItem(key); else localStorage.setItem(key, v) } catch { /* ignore */ }
}

export function todaysMinutes(fallback: number): number {
  const v = Number(read(`minutes:${dateKey()}`))
  return v >= 20 && v <= 120 ? v : fallback
}
export function setTodaysMinutes(m: number) { write(`minutes:${dateKey()}`, String(m)) }

export interface TodayInfo {
  dayId: string; scheduled: boolean; override: boolean; doneToday: boolean; doneDayId?: string
  /** The next day in the Upper A → Lower A → Upper B → Lower B rotation. */
  rotNext: string
}

const nextInRotation = (id?: string) => (id && ROTATION.includes(id) ? ROTATION[(ROTATION.indexOf(id) + 1) % ROTATION.length] : ROTATION[0])

type WeekSettings = Pick<Settings, 'trainDays' | 'foosballDays'>

// Changes to today's pick live in localStorage; this lets screens re-render when they change.
const weekListeners = new Set<() => void>()
let weekVersion = 0
const bumpWeek = () => { weekVersion++; weekListeners.forEach((l) => l()) }
export const useWeekVersion = () => useSyncExternalStore((cb) => { weekListeners.add(cb); return () => { weekListeners.delete(cb) } }, () => weekVersion)

const sig = (s: WeekSettings) => `${s.trainDays.join()}|${s.foosballDays.join()}`
const weekKey = () => `week:${mondayOf(Date.now())}`
const undoKey = () => `focus-undo:${dateKey()}`

/** The week as the calendar plans it. */
export const baseWeek = (s: WeekSettings): Week => scheduleWeek(s.trainDays, s.foosballDays)

/** This week with any days the user swapped (ignored once the training days change). */
export function effectiveWeek(s: WeekSettings): Week {
  try {
    const v = JSON.parse(read(weekKey()) ?? 'null') as { sig: string; week: Week } | null
    if (v && v.sig === sig(s)) return v.week
  } catch { /* ignore */ }
  return baseWeek(s)
}

export const dayLabel = (d: number) => WEEK_LABELS.find(([x]) => x === d)![1]
const longDay = (d: number) => ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d]

/** What a swap did, in a sentence. */
export function swapMessage(r: SwapResult, id: string): string {
  const name = day(id).name
  if (r.moved?.to != null) return `${day(r.moved.id).name} moves to ${longDay(r.moved.to)}.`
  if (r.moved) return `${name} today. No free day is left for ${day(r.moved.id).name} this week.`
  if (r.freed != null) return `${name} today, so ${longDay(r.freed)} is now a rest day.`
  return `${name} today.`
}

/** Make `id` today's workout, trading days so no session is lost; it can be undone until the workout starts. */
export function switchToday(s: WeekSettings, id: string): string {
  const prev = read(weekKey())
  const r = swapInto(effectiveWeek(s), new Date().getDay(), id, s.foosballDays)
  write(weekKey(), JSON.stringify({ sig: sig(s), week: r.week }))
  const msg = swapMessage(r, id)
  write(undoKey(), JSON.stringify({ prev, msg }))
  bumpWeek()
  return msg
}

export function pendingUndo(): string | null {
  try { return (JSON.parse(read(undoKey()) ?? 'null') as { msg: string } | null)?.msg ?? null } catch { return null }
}
export function undoSwitch() {
  try {
    const v = JSON.parse(read(undoKey()) ?? 'null') as { prev: string | null } | null
    if (v) write(weekKey(), v.prev)
  } catch { /* ignore */ }
  write(undoKey(), null)
  bumpWeek()
}
/** Once the workout starts the switch is settled. */
export function clearUndo() { write(undoKey(), null); bumpWeek() }

/** Put the week back the way the calendar plans it. */
export function resetWeek() { write(weekKey(), null); write(undoKey(), null); bumpWeek() }

export const swappedThisWeek = (s: WeekSettings) => swappedDays(baseWeek(s), effectiveWeek(s))

/**
 * Today's workout: the day planned for today (after any swap) if not done yet; otherwise the next day
 * in the Upper A → Lower A → Upper B → Lower B rotation. Extra sessions (arms, care) don't move it on.
 */
export function useToday(settings: WeekSettings): TodayInfo | undefined {
  const v = useWeekVersion()
  const key = `${sig(settings)}|${v}`
  return useLiveQuery(async () => {
    const ended = db.sessions.orderBy('startedAt').reverse().filter((x) => !!x.endedAt && !isCareDay(x.dayId))
    const last = await ended.first()
    const lastRot = await db.sessions.orderBy('startedAt').reverse().filter((x) => !!x.endedAt && !isExtraDay(x.dayId)).first()
    const rotNext = nextInRotation(lastRot?.dayId)
    const doneToday = !!last && dateKey(new Date(last.startedAt)) === dateKey()
    const dow = new Date().getDay()
    const cal = effectiveWeek(settings)[dow]
    const override = (baseWeek(settings)[dow] ?? null) !== (cal ?? null)
    if (cal && !doneToday) return { dayId: cal, scheduled: true, override, doneToday, rotNext }
    return { dayId: rotNext, scheduled: false, override: false, doneToday, doneDayId: doneToday ? last?.dayId : undefined, rotNext }
  }, [key])
}

/** Synchronous best guess for screens that only need the day id. */
export function todaysDay(settings: WeekSettings): { dayId: string; override: boolean } {
  const dow = new Date().getDay()
  const w = effectiveWeek(settings)
  return { dayId: w[dow] ?? DAYS[0].id, override: (baseWeek(settings)[dow] ?? null) !== (w[dow] ?? null) }
}

export function useCarried(dayId: string): Slot[] {
  const group = day(dayId).group
  return useLiveQuery(async () => (await db.carry.where('group').equals(group).toArray()).map((c) => c.slot), [group]) ?? []
}

export interface CycleContext { cycle: CycleInfo; stalled: string[] }

/** Training week, ramp level and deload status, from the first logged session and the manual deload flag. */
export function useCycle(): CycleContext | undefined {
  return useLiveQuery(async () => {
    const first = await db.sessions.orderBy('startedAt').filter((x) => !!x.endedAt && !isCareDay(x.dayId)).first()
    const flag = (await db.kv.get('deloadWeek'))?.value as number | undefined
    const stalled = (await db.progress.toArray()).filter((p) => p.stallCount > 0).map((p) => p.exerciseId)
    const now = Date.now()
    return { cycle: cycleInfo(first?.startedAt ?? null, now, flag === mondayOf(now)), stalled }
  }, [])
}

export async function setDeloadThisWeek(on: boolean) {
  if (on) await db.kv.put({ key: 'deloadWeek', value: mondayOf(Date.now()) })
  else await db.kv.delete('deloadWeek')
}

export function usePlan(dayId: string, minutes: number, settings: Settings): SessionPlan {
  const carry = useCarried(dayId)
  // lifts cut short on a main day wait for the next main day, not an extra session
  const carried = isExtraDay(dayId) ? [] : carry
  const ctx = useCycle()
  const level = isLegsDay(dayId) && !isEdited(dayId) ? settings.legLevel : undefined
  const learning = level === 'easy' || level === 'medium'
  const week = ctx?.cycle ?? cycleInfo(null, Date.now())
  // while learning the moves, sets don't ramp up by the calendar; moving up a level does that
  const cycle = learning ? { ...week, rampLevel: 0 } : week
  const planned = plannedDay(dayId, settings)
  const base = dayId === 'arms' && settings.foosballDays.includes(new Date().getDay()) ? armsForGameNight(planned) : planned
  const t = applyCycle(base, cycle, new Set(ctx?.stalled ?? []))
  // the easier levels keep their own rests, and lifts left over from the full program wait
  const plan = learning ? fitSession(t, Math.min(minutes, naturalMinutes(t))) : fitSession(t, minutes, cycle.deload ? [] : carried)
  const walkSec = hasGear(settings, 'treadmill') && !isCareDay(dayId) ? treadmillWalkSec(plan.warmupSec) : 0
  return { ...plan, ...(walkSec ? { walkSec } : {}), ...(level ? { level } : {}), targetMinutes: minutes, cycle }
}

export type FitTag = 'Kept' | 'Trimmed' | 'Superset' | 'Moved' | 'Added' | 'Longer rest' | 'Two legs'

export interface FitRow { slot: Slot; tag: FitTag; moved: boolean; /** The one-legged lift this replaces today. */ from?: string }

/** Compare a fitted plan with the full template for the picker's change list. */
export function describeFit(plan: SessionPlan, settings: Settings): FitRow[] {
  const t = plannedDay(plan.dayId, settings)
  const rows: FitRow[] = []
  const inPlan = (id: string) => plan.blocks.find((b) => b.items.some((s) => s.exerciseId === id))
  const swaps = plan.swapped ?? []
  for (const orig of t.slots) {
    const sw = swaps.find((x) => x.from === orig.exerciseId)
    if (sw) {
      const b = inPlan(sw.to)
      if (b) { rows.push({ slot: { ...b.items.find((x) => x.exerciseId === sw.to)!, restSec: b.restSec }, tag: 'Two legs', moved: false, from: sw.from }); continue }
    }
    const b = inPlan(orig.exerciseId)
    if (!b) { rows.push({ slot: orig, tag: 'Moved', moved: true }); continue }
    const s = b.items.find((x) => x.exerciseId === orig.exerciseId)!
    const tag: FitTag = b.items.length > 1 ? 'Superset' : s.sets < orig.sets ? 'Trimmed' : b.restSec > orig.restSec ? 'Longer rest' : 'Kept'
    rows.push({ slot: { ...s, restSec: b.restSec }, tag, moved: false })
  }
  for (const b of plan.blocks) for (const s of b.items) {
    if (!t.slots.some((x) => x.exerciseId === s.exerciseId) && !swaps.some((x) => x.to === s.exerciseId)) rows.push({ slot: s, tag: 'Added', moved: false })
  }
  return rows
}
