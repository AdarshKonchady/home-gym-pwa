import { describe, expect, it } from 'vitest'
import { demoDocs } from './demo'
import { mergeGym, sameGym, stateMark, type GymBackup } from './gymMerge'
import { soonest, whenText } from './ui/Reminders'
import { addDays, applyOp, checkOp, dayOf, emptyDocs, labFlag, totals, vitaminsFor, weekStats, type Docs, type Op, topFoods } from './model'

const meal = (id: string, kcal = 100, protein = 10): Op => ({ type: 'meal.add', date: '2026-03-01', meal: { id, at: '08:00', name: id, kcal, protein } })

describe('health data', () => {
  it('applying a change twice changes nothing more', () => {
    const ops: Op[] = [meal('a'), { type: 'tick', date: '2026-03-01', id: 'v', on: true }, { type: 'weight', date: '2026-03-01', kg: 70 }, { type: 'meal.remove', date: '2026-03-01', id: 'zz' }]
    for (const op of ops) { const once = applyOp(emptyDocs(), op); expect(applyOp(once, op)).toEqual(once) }
  })
  it('an emptied day leaves no trace', () => {
    let d = applyOp(emptyDocs(), meal('a'))
    d = applyOp(d, { type: 'meal.remove', date: '2026-03-01', id: 'a' })
    expect(d.months['2026-03']).toEqual({})
  })
  it('days cross months and leap years correctly', () => {
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  })
  it('weekly averages count only days with food logged', () => {
    let d: Docs = applyOp(applyOp(emptyDocs(), meal('a', 2000, 100)), meal('b', 200, 20))
    d = applyOp(d, { type: 'weight', date: '2026-02-20', kg: 68 })
    const w = weekStats(d, '2026-03-03')
    expect(w).toMatchObject({ logged: 1, kcal: 2200, protein: 120, weight: null, weightBefore: 68 })
    expect(w.days.map((x) => x.date)[0]).toBe('2026-02-25')
  })
  it('seasonal vitamins show only in their months, and lab flags follow the lab’s range', () => {
    const m = { ...emptyDocs().medical, vitamins: [{ id: 'd', name: 'D', dose: '', months: [10, 11, 12, 1] }] }
    expect(vitaminsFor(m, '2026-12-01')).toHaveLength(1)
    expect(vitaminsFor(m, '2026-06-01')).toHaveLength(0)
    const l = { id: 'x', date: '2026-01-01', test: 't', unit: '' }
    expect([labFlag({ ...l, value: 5, low: 10 }), labFlag({ ...l, value: 11, low: 10 }), labFlag({ ...l, value: 50, high: 40 }), labFlag({ ...l, value: 1 })]).toEqual(['low', 'ok', 'high', null])
  })
  it('sample data passes the same checks as real data', () => {
    const d = demoDocs('2026-01-03')
    for (const m of dayOf(d, '2026-01-01').meals) expect(() => checkOp({ type: 'meal.add', date: '2026-01-01', meal: m })).not.toThrow()
    expect(() => checkOp({ type: 'profile.save', profile: d.profile })).not.toThrow()
    for (const x of d.medical.labs) expect(() => checkOp({ type: 'medical.save', list: 'labs', item: x })).not.toThrow()
    expect(totals(dayOf(d, '2026-01-03')).kcal).toBeGreaterThan(0)
  })
})

const gym = (starts: number[], load: number, setup = true): GymBackup => ({
  sessions: starts.map((s, i) => ({ id: i + 1, startedAt: s, endedAt: s + 5 })), sets: starts.map((s, i) => ({ id: i + 1, sessionId: i + 1, exerciseId: 'x', at: s + 1 })),
  progress: starts.length ? [{ exerciseId: 'x', load }] : [], carry: [], kv: setup ? [{ key: 'settings', value: { setupDone: true, n: load } }] : [],
})
describe('workout sync', () => {
  it('keeps every workout from both devices, once, with its own sets', () => {
    const m = mergeGym(gym([10, 30], 1), gym([10, 20], 2), null)
    expect(m.sessions.map((s) => s.startedAt)).toEqual([10, 20, 30])
    for (const s of m.sessions) expect(m.sets.filter((x) => x.sessionId === s.id).map((x) => x.at)).toEqual([s.startedAt! + 1])
  })
  it('a new device takes everything, and an existing one is not wiped by an empty copy', () => {
    const full = gym([10], 5), blank = gym([], 0, false)
    expect(sameGym(mergeGym(blank, full, null), full)).toBe(true)
    expect(sameGym(mergeGym(full, blank, null), full)).toBe(true)
  })
  it('weights come from the side that changed since the last sync', () => {
    const base = gym([10], 5), newer = { ...gym([10], 5), progress: [{ exerciseId: 'x', load: 9 }] }
    expect(mergeGym(base, newer, stateMark(base)).progress).toEqual(newer.progress)
    expect(mergeGym(newer, base, stateMark(base)).progress).toEqual(newer.progress)
    expect(mergeGym(gym([10], 1), gym([10, 20], 2), 'other').progress).toEqual([{ exerciseId: 'x', load: 2 }])
  })
})

describe('quick add', () => {
  it('puts the foods eaten most lately first and fills up from the list', () => {
    const food = (id: string) => ({ id, name: id, unit: '1', kcal: 1, protein: 1 })
    let d: Docs = { ...emptyDocs(), foods: ['a', 'b', 'c', 'd', 'e'].map(food) }
    const eat = (date: string, name: string, id: string) => { d = applyOp(d, { type: 'meal.add', date, meal: { id, at: '08:00', name, kcal: 1, protein: 1 } }) }
    eat('2026-01-09', 'd', '1'); eat('2026-01-10', 'd', '2'); eat('2026-01-10', 'c', '3'); eat('2025-12-01', 'e', '4')
    expect(topFoods(d, '2026-01-10').map((f) => f.id)).toEqual(['d', 'c', 'a', 'b'])
  })
})

describe('reminders', () => {
  it('says how far off a reminder is', () => {
    expect([0, 1, 5, 65, -1, -3].map(whenText)).toEqual(['today', 'tomorrow', 'in 5 days', 'in 2 months', '1 day overdue', '3 days overdue'])
  })
  it('puts the soonest first', () => {
    expect(soonest([{ id: 'b', text: 'B', by: '2027-02-28' }, { id: 'a', text: 'A', by: '2027-01-31' }]).map((x) => x.id)).toEqual(['a', 'b'])
  })
})
