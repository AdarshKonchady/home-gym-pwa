import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import { applyCare, day, DAYS, isCareDay, plannedDay, scheduleWeek } from '../domain/program'
import { applyCycle, cycleInfo, mondayOf } from '../domain/cycle'
import { fitSession } from '../domain/timefit'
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

export interface TodayInfo { dayId: string; scheduled: boolean; override: boolean; doneToday: boolean; doneDayId?: string }

const nextInRotation = (id?: string) => (id ? DAYS[(DAYS.findIndex((d) => d.id === id) + 1) % DAYS.length].id : DAYS[0].id)

/**
 * Today's workout: a manual pick wins; then the calendar day if it is a training day not yet done;
 * otherwise the next day in the Upper A → Lower A → Upper B → Lower B rotation.
 */
export function useToday(settings: Pick<Settings, 'trainDays' | 'foosballDays'>): TodayInfo | undefined {
  const key = `${settings.trainDays.join()}|${settings.foosballDays.join()}`
  return useLiveQuery(async () => {
    const last = await db.sessions.orderBy('startedAt').reverse().filter((x) => !!x.endedAt && !isCareDay(x.dayId)).first()
    const doneToday = !!last && dateKey(new Date(last.startedAt)) === dateKey()
    const o = read(`day:${dateKey()}`)
    if (o && !doneToday) return { dayId: o, scheduled: true, override: true, doneToday }
    const cal = scheduleWeek(settings.trainDays, settings.foosballDays)[new Date().getDay()]
    if (cal && !doneToday) return { dayId: cal, scheduled: true, override: false, doneToday }
    return { dayId: nextInRotation(last?.dayId), scheduled: false, override: false, doneToday, doneDayId: doneToday ? last?.dayId : undefined }
  }, [key])
}

/** Synchronous best guess for screens that only need the day id. */
export function todaysDay(settings: Pick<Settings, 'trainDays' | 'foosballDays'>): { dayId: string; override: boolean } {
  const o = read(`day:${dateKey()}`)
  return { dayId: o ?? scheduleWeek(settings.trainDays, settings.foosballDays)[new Date().getDay()] ?? DAYS[0].id, override: !!o }
}
export function setTodaysDay(id: string | null) { write(`day:${dateKey()}`, id) }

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
  const carried = useCarried(dayId)
  const ctx = useCycle()
  const cycle = ctx?.cycle ?? cycleInfo(null, Date.now())
  const base = plannedDay(dayId, settings)
  const t = applyCycle(base, cycle, new Set(ctx?.stalled ?? []))
  return { ...fitSession(t, minutes, cycle.deload ? [] : carried), cycle }
}

export type FitTag = 'Kept' | 'Trimmed' | 'Superset' | 'Moved' | 'Added' | 'Longer rest'

export interface FitRow { slot: Slot; tag: FitTag; moved: boolean }

/** Compare a fitted plan with the full template for the picker's change list. */
export function describeFit(plan: SessionPlan, settings: Settings): FitRow[] {
  const t = plannedDay(plan.dayId, settings)
  const rows: FitRow[] = []
  const inPlan = (id: string) => plan.blocks.find((b) => b.items.some((s) => s.exerciseId === id))
  for (const orig of t.slots) {
    const b = inPlan(orig.exerciseId)
    if (!b) { rows.push({ slot: orig, tag: 'Moved', moved: true }); continue }
    const s = b.items.find((x) => x.exerciseId === orig.exerciseId)!
    const tag: FitTag = b.items.length > 1 ? 'Superset' : s.sets < orig.sets ? 'Trimmed' : b.restSec > orig.restSec ? 'Longer rest' : 'Kept'
    rows.push({ slot: { ...s, restSec: b.restSec }, tag, moved: false })
  }
  for (const b of plan.blocks) for (const s of b.items) {
    if (!t.slots.some((x) => x.exerciseId === s.exerciseId)) rows.push({ slot: s, tag: 'Added', moved: false })
  }
  return rows
}
