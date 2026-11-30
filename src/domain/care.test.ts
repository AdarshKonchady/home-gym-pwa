import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { afterCare, initialState, nextTarget } from './overload'
import { applyCare, day, setCarePhase } from './program'
import { fitSession, planSets } from './timefit'
import { DEFAULT_SETTINGS } from './defaults'
import type { Settings, SetLog, Slot } from './types'

const settings: Settings = { ...DEFAULT_SETTINGS, defaultMinutes: 60, voice: false, care: true, setupDone: true }
const logs = (load: number, reps: number[], rir: number[]): SetLog[] =>
  reps.map((r, i) => ({ sessionId: 1, exerciseId: 'x', setIndex: i, load, reps: r, rir: rir[i], at: 0 }))
const kick: Slot = { exerciseId: 'db-kickback', sets: 3, repMin: 12, repMax: 15, restSec: 60 }
const hold: Slot = { exerciseId: 'tri-iso-hold', sets: 4, repMin: 30, repMax: 45, restSec: 45 }

describe('triceps care', () => {
  it('the care routine runs in full in under 25 minutes', () => {
    const p = fitSession(day('care-triceps'), 30)
    expect(planSets(p)).toBe(day('care-triceps').slots.reduce((t, s) => t + s.sets, 0))
    expect(p.deferred).toEqual([])
    expect(p.estimatedSec / 60).toBeLessThan(25)
  })
  it('the foosball warm-up takes under 5 minutes in every phase', () => {
    for (const ph of ['calm', 'build', 'speed', 'maintain'] as const) {
      setCarePhase(ph)
      const p = fitSession(day('care-foosball'), 30)
      expect(planSets(p)).toBe(day('care-foosball').slots.reduce((t, s) => t + s.sets, 0))
      expect(p.estimatedSec / 60).toBeLessThan(5)
    }
    setCarePhase('calm')
  })
  it('pain 0–3 progresses normally', () => {
    const l = logs(10, [15, 15, 15], [2, 2, 1])
    const p = afterCare(initialState(kick, settings), kick, l, settings, 2)
    expect(p).toEqual(nextTarget(initialState(kick, settings), kick, l, settings))
    expect(p.load).toBe(10)
    expect(p.note).toMatch(/Reps first/)
  })
  it('pain 4–5 holds the weight', () => {
    const p = afterCare(initialState(kick, settings), kick, logs(10, [15, 15, 15], [2, 2, 1]), settings, 5)
    expect(p.load).toBe(10)
    expect(p.note).toMatch(/same weight/)
  })
  it('pain 6+ drops one step and resets reps', () => {
    const p = afterCare(initialState(kick, settings), kick, logs(10, [15, 15, 15], [2, 2, 1]), settings, 7)
    expect(p.load).toBe(7.5)
    expect(p.repGoal).toEqual([12, 12, 12])
  })
  it('timed holds add about 5 s per hold up to the top of the range', () => {
    const p = nextTarget(initialState(hold, settings), hold, logs(0, [30, 30, 35, 30], [3, 3, 3, 3]), settings)
    expect(p.repGoal).toEqual([35, 35, 40, 35])
    const top = nextTarget(p, hold, logs(0, [45, 45, 45, 45], [3, 3, 3, 3]), settings)
    expect(top.repGoal).toEqual([45, 45, 45, 45])
  })
  it('timed holds count seconds, not reps, for session time', () => {
    const p = fitSession({ ...day('care-foosball'), slots: [hold] }, 30)
    expect(p.estimatedSec).toBeLessThan(4 * 40 + 3 * 45 + 60 + 240 + 1)
  })
  it('dips are swapped for close-grip push-ups while care is on', () => {
    const ua = applyCare(day('upper-a'))
    expect(ua.slots.map((s) => s.exerciseId)).toContain('close-grip-pushup')
    expect(ua.slots.map((s) => s.exerciseId)).not.toContain('dips')
    const ub = applyCare(day('upper-b'))
    expect(ub.extras.map((s) => s.exerciseId)).not.toContain('dips')
  })
})

describe('foosball warm-up', () => {
  it('never calibrates or changes weights', async () => {
    const { startSession, finishSession, isWarmupOnly } = await import('../session')
    const { db } = await import('../db')
    expect(isWarmupOnly('care-foosball')).toBe(true)
    const plan = fitSession(day('care-foosball'), 30)
    const a = await startSession(plan, settings)
    expect(a.calibrating).toEqual([])
    const logsDone = [
      { sessionId: a.sessionId, exerciseId: 'tri-iso-hold', setIndex: 0, load: 0, reps: 30, rir: 3, at: 1 },
      { sessionId: a.sessionId, exerciseId: 'forearm-rotation', setIndex: 0, load: 2.5, reps: 10, rir: 3, at: 2 },
    ]
    await finishSession({ ...a, logs: logsDone }, settings)
    expect(await db.progress.get('forearm-rotation')).toBeUndefined()
    expect(await db.sets.where('sessionId').equals(a.sessionId).count()).toBe(2)
  })
})
