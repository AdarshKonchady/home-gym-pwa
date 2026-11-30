import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it } from 'vitest'
import { calibrate } from './calibrate'
import { applyCycle, cycleInfo, mondayOf } from './cycle'
import { exercise, registerCustomExercises, hasExercise } from './exercises'
import { afterDeload, initialState, nextTarget } from './overload'
import { baseDay, day, setProgramOverrides } from './program'
import { fitSession, mainLifts, planSets, SHORT_WARMUP_SEC, treadmillWalkSec } from './timefit'
import { DEFAULT_SETTINGS } from './defaults'
import type { Exercise, Settings, SetLog, Slot } from './types'
import { buildSteps } from '../session'

const settings: Settings = { ...DEFAULT_SETTINGS, defaultMinutes: 60, voice: false, care: false, setupDone: true }
const WEEK = 7 * 86400000
const logs = (load: number, reps: number[], rir: number[]): SetLog[] =>
  reps.map((r, i) => ({ sessionId: 1, exerciseId: 'x', setIndex: i, load, reps: r, rir: rir[i], at: 0 }))

afterEach(() => { setProgramOverrides({}); registerCustomExercises([]) })

describe('training cycle', () => {
  const start = mondayOf(new Date('2026-11-30T10:00:00').getTime())
  it('counts weeks in 6-week blocks with week 6 as the deload', () => {
    expect(cycleInfo(start, start + 2 * 86400000)).toMatchObject({ week: 1, weekInBlock: 1, deload: false, rampLevel: 0 })
    expect(cycleInfo(start, start + 2 * WEEK)).toMatchObject({ week: 3, rampLevel: 1 })
    expect(cycleInfo(start, start + 4 * WEEK)).toMatchObject({ week: 5, rampLevel: 2 })
    expect(cycleInfo(start, start + 5 * WEEK)).toMatchObject({ week: 6, deload: true, rampLevel: 0 })
    expect(cycleInfo(start, start + 6 * WEEK)).toMatchObject({ week: 7, weekInBlock: 1, deload: false })
  })
  it('a manual deload overrides the ramp', () => {
    expect(cycleInfo(start, start + 3 * WEEK, true)).toMatchObject({ deload: true, rampLevel: 0 })
  })
  it('ramp adds a set to the main lifts, then the first isolation lift, skipping stalled lifts', () => {
    const ua = day('upper-a')
    const r1 = applyCycle(ua, cycleInfo(start, start + 2 * WEEK))
    expect(r1.slots.find((s) => s.exerciseId === 'db-bench')!.sets).toBe(5)
    expect(r1.slots.find((s) => s.exerciseId === 'pullup')!.sets).toBe(5)
    expect(r1.slots.find((s) => s.exerciseId === 'lateral-raise')!.sets).toBe(3)
    const r2 = applyCycle(ua, cycleInfo(start, start + 4 * WEEK), new Set(['pullup']))
    expect(r2.slots.find((s) => s.exerciseId === 'lateral-raise')!.sets).toBe(4)
    expect(r2.slots.find((s) => s.exerciseId === 'pullup')!.sets).toBe(4)
  })
  it('deload halves sets and drops extras', () => {
    const d = applyCycle(day('upper-a'), cycleInfo(start, start + 5 * WEEK))
    expect(d.slots.map((s) => s.sets)).toEqual(d.slots.map(() => 2))
    expect(d.extras).toEqual([])
    expect(planSets(fitSession(d, 60))).toBe(d.slots.length * 2)
  })
  it('a deload session keeps weights and counts the session', () => {
    const bench: Slot = { exerciseId: 'db-bench', sets: 2, repMin: 6, repMax: 10, restSec: 150 }
    const p = afterDeload({ ...initialState(bench, settings), load: 40, stallCount: 1 }, logs(40, [8, 8], [3, 3]))
    expect(p.load).toBe(40)
    expect(p.stallCount).toBe(0)
    expect(p.sessions).toBe(1)
  })
})

describe('calibration', () => {
  const row: Slot = { exerciseId: 'db-row', sets: 3, repMin: 8, repMax: 12, restSec: 120 }
  it('way too easy jumps two steps, easy jumps one', () => {
    expect(calibrate(35, row, 12, 3, settings).load).toBe(40)
    expect(calibrate(35, row, 12, 2, settings).load).toBe(37.5)
  })
  it('too heavy drops one step; in range keeps the weight', () => {
    expect(calibrate(35, row, 6, 0, settings).load).toBe(30)
    expect(calibrate(35, row, 10, 1, settings).load).toBe(35)
  })
  it('never exceeds the PowerBlock cap and ignores bodyweight lifts', () => {
    expect(calibrate(50, row, 12, 3, settings).load).toBe(50)
    expect(calibrate(0, { exerciseId: 'pullup', sets: 3, repMin: 6, repMax: 10, restSec: 150 }, 10, 3, settings).load).toBe(0)
  })
  it('the overload engine counts sessions toward finishing calibration', () => {
    const s: Slot = { exerciseId: 'db-bench', sets: 3, repMin: 6, repMax: 10, restSec: 150 }
    expect(nextTarget(initialState(s, settings), s, logs(30, [8, 8, 8], [1, 1, 1]), settings).sessions).toBe(1)
  })
})

describe('warm-up sets', () => {
  it('ramp sets come before the first main lift, one before the second loaded main lift', () => {
    const plan = fitSession(day('upper-b'), 60)
    const steps = buildSteps(plan)
    const warm = steps.filter((s) => s.kind === 'warmup')
    expect(warm.map((s) => s.kind === 'warmup' && [s.slot.exerciseId, s.pct])).toEqual([['incline-db-press', 0.5], ['incline-db-press', 0.75]])
    expect(steps[0].kind).toBe('warmup')
  })
  it('bodyweight main lifts get no warm-up; short sessions get a single ramp set', () => {
    const steps = buildSteps(fitSession(day('upper-a'), 20))
    const warm = steps.filter((s) => s.kind === 'warmup')
    expect(warm.every((s) => s.kind === 'warmup' && s.slot.exerciseId === 'db-bench')).toBe(true)
    expect(warm.length).toBe(1)
  })
  it('with a treadmill the session opens with a brisk walk inside the warm-up time', () => {
    const plan = fitSession(day('upper-a'), 60)
    expect(buildSteps({ ...plan, walkSec: treadmillWalkSec(plan.warmupSec) })[0]).toEqual({ kind: 'rest', sec: 120, reason: 'walk' })
    expect(buildSteps(plan)[0].kind).not.toBe('rest')
    expect(treadmillWalkSec(SHORT_WARMUP_SEC)).toBeLessThanOrEqual(SHORT_WARMUP_SEC)
    expect(treadmillWalkSec(0)).toBe(0)
  })
  it('lower days warm up both loaded main lifts', () => {
    const warm = buildSteps(fitSession(day('lower-a'), 60)).filter((s) => s.kind === 'warmup')
    expect(new Set(warm.map((s) => s.kind === 'warmup' && s.slot.exerciseId))).toEqual(new Set(['split-squat', 'db-rdl']))
  })
})

describe('editable program', () => {
  it('overrides replace a day; the base plan stays intact', () => {
    setProgramOverrides({ 'upper-a': { slots: [{ exerciseId: 'dips', sets: 4, repMin: 6, repMax: 10, restSec: 150 }, { exerciseId: 'chinup', sets: 4, repMin: 6, repMax: 10, restSec: 150 }] } })
    expect(day('upper-a').slots.map((s) => s.exerciseId)).toEqual(['dips', 'chinup'])
    expect(mainLifts(day('upper-a'))).toEqual(['dips', 'chinup'])
    expect(baseDay('upper-a').slots.length).toBe(7)
    expect(day('upper-b').slots.length).toBe(7)
  })
  it('custom exercises can be used in a day and fit like any other lift', () => {
    const custom: Exercise = { id: 'custom-close-grip-press', name: 'Close-grip DB press', kind: 'compound', pattern: 'push', load: 'powerblock', primary: ['triceps'], secondary: [], startLoad: 25, cues: [], demo: 'bench-flat', swaps: [] }
    registerCustomExercises([custom])
    setProgramOverrides({ 'upper-b': { slots: [...baseDay('upper-b').slots, { exerciseId: custom.id, sets: 3, repMin: 8, repMax: 12, restSec: 120 }] } }, hasExercise)
    expect(exercise(custom.id).name).toBe('Close-grip DB press')
    expect(fitSession(day('upper-b'), 120).blocks.some((b) => b.items.some((s) => s.exerciseId === custom.id))).toBe(true)
  })
  it('slots for deleted custom exercises are dropped', () => {
    setProgramOverrides({ 'upper-b': { slots: [{ exerciseId: 'custom-gone', sets: 3, repMin: 8, repMax: 12, restSec: 90 }, { exerciseId: 'chinup', sets: 3, repMin: 8, repMax: 12, restSec: 150 }] } }, hasExercise)
    expect(day('upper-b').slots.map((s) => s.exerciseId)).toEqual(['chinup'])
  })
})
