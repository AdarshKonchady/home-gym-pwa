import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { day } from './domain/program'
import { fitSession } from './domain/timefit'
import { buildSteps, canReorder, doNext, remainingBlocks, type ActiveSession } from './session'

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
