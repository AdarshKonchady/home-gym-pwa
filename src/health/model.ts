/**
 * The health data and every change that can be made to it. Shared by the app and the server: the app
 * applies a change straight away, the server checks it and applies the same change to the saved file.
 * No personal data lives in this repo; it is stored in a separate private repo (see server/store.ts).
 */
export interface Meal { id: string; at: string; name: string; kcal: number; protein: number; est?: boolean }
export interface Day { meals: Meal[]; ticks: Record<string, true>; weight?: number }
export interface Food { id: string; name: string; unit: string; kcal: number; protein: number; est?: boolean }
export interface Profile { kcal: number; proteinMin: number; proteinMax: number; weightGoal?: number; /** No scale before this date. */ weightFrom?: string; goals: string[] }
/** `months` (1–12) limits a vitamin to part of the year. */
export interface Vitamin { id: string; name: string; dose: string; months?: number[] }
export interface Note { id: string; name: string; detail: string }
export interface Lab { id: string; date: string; test: string; value: number; unit: string; low?: number; high?: number; note?: string }
export interface Due { id: string; text: string; by: string }
export interface Question { id: string; text: string; done?: boolean }
export interface Medical { vitamins: Vitamin[]; meds: Note[]; conditions: Note[]; labs: Lab[]; due: Due[]; questions: Question[] }
export interface Report { id: string; date: string; title: string; summary: string; points: string[]; next: string[] }
/** One file per month: date → day. */
export type Month = Record<string, Day>
export interface Docs { profile: Profile; foods: Food[]; medical: Medical; reports: Report[]; months: Record<string, Month> }

export const EMPTY_PROFILE: Profile = { kcal: 2000, proteinMin: 60, proteinMax: 100, goals: [] }
export const emptyMedical = (): Medical => ({ vitamins: [], meds: [], conditions: [], labs: [], due: [], questions: [] })
export const emptyDocs = (): Docs => ({ profile: { ...EMPTY_PROFILE }, foods: [], medical: emptyMedical(), reports: [], months: {} })
export const emptyDay = (): Day => ({ meals: [], ticks: {} })

export type MedicalList = keyof Medical
export type Op =
  | { type: 'meal.add'; date: string; meal: Meal }
  | { type: 'meal.remove'; date: string; id: string }
  | { type: 'tick'; date: string; id: string; on: boolean }
  | { type: 'weight'; date: string; kg: number | null }
  | { type: 'food.save'; food: Food }
  | { type: 'food.remove'; id: string }
  | { type: 'profile.save'; profile: Profile }
  | { type: 'medical.save'; list: MedicalList; item: { id: string } & Record<string, unknown> }
  | { type: 'medical.remove'; list: MedicalList; id: string }

// ---- checking what comes in (the server never trusts the browser)
export class BadOp extends Error {}
const bad = (what: string): never => { throw new BadOp(what) }
const obj = (x: unknown): Record<string, unknown> => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : bad('object'))
const text = (x: unknown, max: number, what: string, min = 1): string => {
  const s = typeof x === 'string' ? x.trim() : bad(what)
  return s.length >= min && s.length <= max ? s : bad(what)
}
const num = (x: unknown, lo: number, hi: number, what: string): number => (typeof x === 'number' && Number.isFinite(x) && x >= lo && x <= hi ? Math.round(x * 1000) / 1000 : bad(what))
const id = (x: unknown): string => (typeof x === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/i.test(x) ? x : bad('id'))
export const isDate = (x: unknown): x is string => {
  if (typeof x !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(x)) return false
  const d = new Date(`${x}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === x
}
const date = (x: unknown): string => (isDate(x) ? x : bad('date'))
const opt = <T>(x: unknown, f: (x: unknown) => T): T | undefined => (x === undefined || x === null || x === '' ? undefined : f(x))
/** Drop undefined fields so saved files stay tidy. */
const tidy = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T
const flag = (x: unknown) => (x === true ? true : undefined)

const checkMeal = (x: unknown): Meal => {
  const m = obj(x)
  return tidy({ id: id(m.id), at: typeof m.at === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(m.at) ? m.at : bad('time'), name: text(m.name, 120, 'name'), kcal: num(m.kcal, 0, 10000, 'calories'), protein: num(m.protein, 0, 1000, 'protein'), est: flag(m.est) })
}
const checkFood = (x: unknown): Food => {
  const f = obj(x)
  return tidy({ id: id(f.id), name: text(f.name, 80, 'name'), unit: text(f.unit, 40, 'unit'), kcal: num(f.kcal, 0, 10000, 'calories'), protein: num(f.protein, 0, 1000, 'protein'), est: flag(f.est) })
}
const checkProfile = (x: unknown): Profile => {
  const p = obj(x)
  const lo = num(p.proteinMin, 0, 500, 'protein')
  return tidy({ kcal: num(p.kcal, 1200, 6000, 'calories'), proteinMin: lo, proteinMax: num(p.proteinMax, lo, 500, 'protein'), weightGoal: opt(p.weightGoal, (v) => num(v, 30, 300, 'weight')),
    weightFrom: opt(p.weightFrom, date), goals: Array.isArray(p.goals) && p.goals.length <= 10 ? p.goals.map((g) => text(g, 200, 'goal')) : bad('goals') })
}
const note = (x: unknown): Note => { const n = obj(x); return { id: id(n.id), name: text(n.name, 120, 'name'), detail: text(n.detail ?? '', 1000, 'detail', 0) } }
const CHECK: { [K in MedicalList]: (x: unknown) => Medical[K][number] } = {
  vitamins: (x) => { const v = obj(x); return tidy({ id: id(v.id), name: text(v.name, 120, 'name'), dose: text(v.dose ?? '', 120, 'dose', 0), months: opt(v.months, (m) => (Array.isArray(m) && m.length <= 12 ? m.map((n) => num(n, 1, 12, 'month')) : bad('months'))) }) },
  meds: note, conditions: note,
  labs: (x) => { const l = obj(x); return tidy({ id: id(l.id), date: date(l.date), test: text(l.test, 80, 'test'), value: num(l.value, -1e6, 1e6, 'value'), unit: text(l.unit ?? '', 30, 'unit', 0), low: opt(l.low, (v) => num(v, -1e6, 1e6, 'low')), high: opt(l.high, (v) => num(v, -1e6, 1e6, 'high')), note: opt(l.note, (v) => text(v, 500, 'note')) }) },
  due: (x) => { const d = obj(x); return { id: id(d.id), text: text(d.text, 300, 'text'), by: date(d.by) } },
  questions: (x) => { const q = obj(x); return tidy({ id: id(q.id), text: text(q.text, 500, 'text'), done: flag(q.done) }) },
}
const list = (x: unknown): MedicalList => (typeof x === 'string' && Object.hasOwn(CHECK, x) ? (x as MedicalList) : bad('list'))

/** A clean copy of a change, or a BadOp error. */
export function checkOp(x: unknown): Op {
  const o = obj(x)
  switch (o.type) {
    case 'meal.add': return { type: o.type, date: date(o.date), meal: checkMeal(o.meal) }
    case 'meal.remove': return { type: o.type, date: date(o.date), id: id(o.id) }
    case 'tick': return { type: o.type, date: date(o.date), id: id(o.id), on: o.on === true }
    case 'weight': return { type: o.type, date: date(o.date), kg: o.kg === null ? null : num(o.kg, 20, 400, 'weight') }
    case 'food.save': return { type: o.type, food: checkFood(o.food) }
    case 'food.remove': return { type: o.type, id: id(o.id) }
    case 'profile.save': return { type: o.type, profile: checkProfile(o.profile) }
    case 'medical.save': { const l = list(o.list); return { type: o.type, list: l, item: CHECK[l](o.item) as unknown as { id: string } & Record<string, unknown> } }
    case 'medical.remove': return { type: o.type, list: list(o.list), id: id(o.id) }
    default: return bad('type')
  }
}

// ---- applying changes
const upsert = <T extends { id: string }>(xs: T[], x: T): T[] => (xs.some((y) => y.id === x.id) ? xs.map((y) => (y.id === x.id ? x : y)) : [...xs, x])
const without = <T extends { id: string }>(xs: T[], gone: string): T[] => xs.filter((y) => y.id !== gone)
export const monthOf = (d: string) => d.slice(0, 7)

function editDay(m: Month, d: string, f: (day: Day) => Day): Month {
  const next = f(m[d] ?? emptyDay())
  const out = { ...m }
  if (!next.meals.length && !Object.keys(next.ticks).length && next.weight == null) delete out[d]
  else out[d] = next
  return out
}

/** Which saved file a change touches. */
export function fileOf(op: Op): { path: string; key: 'months' | 'foods' | 'profile' | 'medical'; month?: string } {
  if (op.type === 'meal.add' || op.type === 'meal.remove' || op.type === 'tick' || op.type === 'weight') return { path: `days/${monthOf(op.date)}.json`, key: 'months', month: monthOf(op.date) }
  if (op.type === 'food.save' || op.type === 'food.remove') return { path: 'foods.json', key: 'foods' }
  if (op.type === 'profile.save') return { path: 'profile.json', key: 'profile' }
  return { path: 'medical.json', key: 'medical' }
}

/** Every change can be applied twice with the same result, so a retry after a lost reply is safe. */
export function applyOp(d: Docs, op: Op): Docs {
  const onDay = (dt: string, f: (day: Day) => Day): Docs => ({ ...d, months: { ...d.months, [monthOf(dt)]: editDay(d.months[monthOf(dt)] ?? {}, dt, f) } })
  switch (op.type) {
    case 'meal.add': return onDay(op.date, (x) => ({ ...x, meals: upsert(x.meals, op.meal).sort((a, b) => a.at.localeCompare(b.at)) }))
    case 'meal.remove': return onDay(op.date, (x) => ({ ...x, meals: without(x.meals, op.id) }))
    case 'tick': return onDay(op.date, (x) => { const ticks = { ...x.ticks }; if (op.on) ticks[op.id] = true; else delete ticks[op.id]; return { ...x, ticks } })
    case 'weight': return onDay(op.date, (x) => { const y = { ...x }; if (op.kg == null) delete y.weight; else y.weight = op.kg; return y })
    case 'food.save': return { ...d, foods: upsert(d.foods, op.food) }
    case 'food.remove': return { ...d, foods: without(d.foods, op.id) }
    case 'profile.save': return { ...d, profile: op.profile }
    case 'medical.save': return { ...d, medical: { ...d.medical, [op.list]: upsert(d.medical[op.list] as { id: string }[], op.item) } }
    case 'medical.remove': return { ...d, medical: { ...d.medical, [op.list]: without(d.medical[op.list] as { id: string }[], op.id) } }
  }
}

// ---- reading
export const dayOf = (d: Docs, dt: string): Day => d.months[monthOf(dt)]?.[dt] ?? emptyDay()
/** The regular foods eaten most in the last two weeks, topped up from the list. */
export function topFoods(d: Docs, date: string, n = 4): Food[] {
  const count = new Map<string, number>()
  for (let i = 0; i < 14; i++) for (const m of dayOf(d, addDays(date, -i)).meals) count.set(m.name, (count.get(m.name) ?? 0) + 1)
  return d.foods.map((f, i) => ({ f, i, c: count.get(f.name) ?? 0 })).sort((a, b) => b.c - a.c || a.i - b.i).slice(0, n).map((x) => x.f)
}
export const totals = (day: Day) => day.meals.reduce((t, m) => ({ kcal: t.kcal + m.kcal, protein: t.protein + m.protein }), { kcal: 0, protein: 0 })
/** Local calendar date, never UTC. */
export const localDate = (t = new Date()) => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`
export const addDays = (dt: string, n: number) => { const [y, m, d] = dt.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10) }
export const vitaminsFor = (m: Medical, dt: string) => m.vitamins.filter((v) => !v.months?.length || v.months.includes(Number(dt.slice(5, 7))))
export const labFlag = (l: Lab): 'low' | 'high' | 'ok' | null => (l.low == null && l.high == null ? null : l.low != null && l.value < l.low ? 'low' : l.high != null && l.value > l.high ? 'high' : 'ok')

export interface WeekStats { days: { date: string; kcal: number; protein: number; logged: boolean }[]; logged: number; kcal: number; protein: number; vitamins: number; vitaminsDue: number; weight: number | null; weightBefore: number | null }
/** The seven days ending on `end`; averages count only days with food logged. */
export function weekStats(d: Docs, end: string): WeekStats {
  const dates = Array.from({ length: 7 }, (_, i) => addDays(end, i - 6))
  const days = dates.map((dt) => { const day = dayOf(d, dt); return { date: dt, ...totals(day), logged: day.meals.length > 0 } })
  const on = days.filter((x) => x.logged)
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)
  const weights = (from: string) => Array.from({ length: 7 }, (_, i) => dayOf(d, addDays(from, i)).weight).filter((w): w is number => w != null)
  return {
    days, logged: on.length, kcal: Math.round(avg(on.map((x) => x.kcal)) ?? 0), protein: Math.round(avg(on.map((x) => x.protein)) ?? 0),
    vitamins: dates.reduce((n, dt) => n + vitaminsFor(d.medical, dt).filter((v) => dayOf(d, dt).ticks[v.id]).length, 0),
    vitaminsDue: dates.reduce((n, dt) => n + vitaminsFor(d.medical, dt).length, 0),
    weight: avg(weights(dates[0])), weightBefore: avg(weights(addDays(dates[0], -7))),
  }
}
