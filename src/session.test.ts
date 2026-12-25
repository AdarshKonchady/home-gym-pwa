import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from './domain/defaults'
import { day } from './domain/program'
import { fitSession } from './domain/timefit'
import { db } from './db'
import { abandonSession, allDone, buildSteps, startSession, canReorder, doNext, remainingBlocks, setsLeft, skipExercise, type ActiveSession, type Step } from './session'

function session(minutes = 60): ActiveSession {
  const plan = fitSession(day('upper-a'), minutes)
  return { sessionId: 1, plan, steps: buildSteps(plan), idx: 0, startedAt: 0, restEndsAt: null, logs: [], loads: {}, goals: {}, calibrating: [] }
}
const names = (a: ActiveSession) => a.plan.blocks.map((b) => b.items.map((s) => s.exerciseId).join('+'))

describe('reordering during a session', () => {
  it('any exercise can go first before starting', () => {
    const a = session()
    expect(canReorder(a)).toBe(true)
    const b = doNext(a, 4)
    expect(names(b)[0]).toBe(names(a)[4])
    expect(b.idx).toBe(0)
    expect(b.steps[0].kind).toBe('work')
  })
  it('not allowed in the middle of an exercise', () => {
    const a = session()
    const firstWork = a.steps.findIndex((s) => s.kind === 'work')
    expect(canReorder({ ...a, idx: firstWork + 1 })).toBe(false)
  })
  it('between exercises, finished ones stay put and the rest timer keeps running', () => {
    const a = session()
    const trans = a.steps.findIndex((s) => s.kind === 'rest' && s.reason === 'transition')
    const mid = { ...a, idx: trans, restEndsAt: 12345 }
    expect(canReorder(mid)).toBe(true)
    expect(remainingBlocks(mid)).toEqual([1, 2, 3, 4, 5])
    const b = doNext(mid, 5)
    expect(names(b).slice(0, 2)).toEqual(['db-bench', 'dips'])
    expect(b.steps[b.idx].kind).toBe('rest')
    expect(b.restEndsAt).toBe(12345)
    const next = b.steps[b.idx + 1]
    expect(next.kind === 'work' && next.slot.exerciseId).toBe('dips')
  })
})

const ids = (steps: Step[]) => steps.flatMap((s) => (s.kind === 'rest' ? [] : [s.slot.exerciseId]))
const firstSet = (a: ActiveSession, id: string) => a.steps.findIndex((s) => s.kind === 'work' && s.slot.exerciseId === id)

describe('skipping an exercise during a session', () => {
  it('drops its sets, goes straight to the next exercise and notes the skip', () => {
    const a = session()
    const at = firstSet(a, 'lateral-raise')
    const b = skipExercise({ ...a, idx: at }, 'lateral-raise')
    expect(ids(b.steps)).not.toContain('lateral-raise')
    expect(b.skipped).toEqual(['lateral-raise'])
    expect(b.idx).toBe(at)
    const now = b.steps[b.idx]
    expect(now.kind === 'work' && now.slot.exerciseId).toBe('ez-curl')
    expect(b.steps.slice(0, at)).toEqual(a.steps.slice(0, at))
  })
  it('never leaves two rests in a row or a rest at the end', () => {
    const a = session()
    for (const id of ['db-bench', 'lateral-raise', 'db-row', 'dips']) {
      const b = skipExercise(a, id)
      b.steps.forEach((s, i) => expect(s.kind === 'rest' && b.steps[i + 1]?.kind === 'rest').toBe(false))
      expect(b.steps[b.steps.length - 1].kind).not.toBe('rest')
    }
  })
  it('keeps the sets already logged and the sets already done', () => {
    const a = session()
    const at = firstSet(a, 'lateral-raise') + 2
    const logs = [{ sessionId: 1, exerciseId: 'lateral-raise', setIndex: 0, load: 10, reps: 15, rir: 2, at: 1 }]
    const b = skipExercise({ ...a, idx: at, logs }, 'lateral-raise')
    expect(b.logs).toEqual(logs)
    expect(b.steps.slice(0, at)).toEqual(a.steps.slice(0, at))
    expect(setsLeft(b, 'lateral-raise')).toBe(0)
  })
  it('a superset partner carries on alone with its own full rest', () => {
    const a = session()
    const b = skipExercise({ ...a, idx: firstSet(a, 'db-shoulder-press') }, 'db-shoulder-press')
    const left = b.steps.slice(b.idx)
    expect(left.filter((s) => s.kind === 'work' && s.slot.exerciseId === 'db-row')).toHaveLength(3)
    const rest = left[1]
    expect(rest.kind === 'rest' && rest.reason).toBe('set')
    expect(rest.kind === 'rest' && rest.sec).toBe(120)
  })
  it('skipping from a rest keeps that rest, longer when the superset partner now rests alone', () => {
    const a = session()
    const sw = firstSet(a, 'db-shoulder-press') + 1
    expect(a.steps[sw]).toMatchObject({ kind: 'rest', reason: 'switch' })
    const b = skipExercise({ ...a, idx: sw, restEndsAt: 50_000 }, 'db-row')
    expect(b.steps[b.idx]).toMatchObject({ kind: 'rest', reason: 'set', sec: 120 })
    expect(b.restEndsAt).toBe(50_000 + 105_000)
    const next = b.steps[b.idx + 1]
    expect(next.kind === 'work' && next.slot.exerciseId).toBe('db-shoulder-press')
  })
  it('skipping the last exercise ends the workout', () => {
    const a = session()
    const b = skipExercise({ ...a, idx: firstSet(a, 'dips') }, 'dips')
    expect(allDone(b)).toBe(true)
  })
  it('reordering afterwards does not bring a skipped exercise back', () => {
    const a = skipExercise(session(), 'lateral-raise')
    expect(ids(doNext(a, 5).steps)).not.toContain('lateral-raise')
    expect(ids(buildSteps(a.plan, ['lateral-raise']))).not.toContain('lateral-raise')
  })
})

describe('starting a workout', () => {
  it('the opening treadmill walk counts down from the start', async () => {
    const plan = { ...fitSession(day('upper-a'), 60), walkSec: 60 }
    const before = Date.now()
    const a = await startSession(plan, DEFAULT_SETTINGS)
    expect(a.steps[0]).toMatchObject({ kind: 'rest', reason: 'walk' })
    expect(a.restEndsAt).toBeGreaterThanOrEqual(before + 60_000)
  })
})

describe('discarding a workout', () => {
  const a = (sessionId: number, startedAt: number) => ({ sessionId, startedAt }) as unknown as Parameters<typeof abandonSession>[0]
  const plan = {} as never
  it('removes the unfinished workout', async () => {
    const id = (await db.sessions.add({ dayId: 'lower-a', startedAt: 1000, plan })) as number
    await abandonSession(a(id, 1001))
    expect(await db.sessions.get(id)).toBeUndefined()
  })
  it('never removes a finished workout that now has its number', async () => {
    const id = (await db.sessions.add({ dayId: 'lower-a', startedAt: 500, endedAt: 900, plan })) as number
    await abandonSession(a(id, 1001))
    expect(await db.sessions.get(id)).toBeDefined()
  })
})
