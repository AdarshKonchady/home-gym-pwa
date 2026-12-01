import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, migrateSettings } from './defaults'
import { powerblockSettings, powerblockSetup, powerblockSteps, stepUp } from './equipment'
import { exercise } from './exercises'
import { bigJump, onGrid } from './overload'
import { fitToHandles, microInHandles, setupChange, warmLoadOf } from './setup'
import type { Slot } from './types'

const slot = (exerciseId: string) => ({ exerciseId, repMin: 8, repMax: 12 }) as Slot
const work = (id: string, round = 0) => ({ kind: 'work' as const, round, slot: slot(id) })
const rest = { kind: 'rest' as const }
const s = DEFAULT_SETTINGS

describe('PowerBlock settings', () => {
  it('names the colour rail and the micro weights for each weight', () => {
    expect(powerblockSetup(17.5)).toEqual({ pin: 'in the black rail (1st)', micro: 1 })
    expect(powerblockSetup(30)).toEqual({ pin: 'in the white rail (2nd)', micro: 2 })
    expect(powerblockSetup(45)).toEqual({ pin: 'in the green rail (4th)', micro: 0 })
    expect(powerblockSetup(7.5).micro).toBe(1)
  })

  it('lists only what has to move', () => {
    expect(powerblockSteps(17.5, 30)).toEqual(['Selector pin in the white rail (2nd)', '2 micro weights in each handle (add 1)'])
    expect(powerblockSteps(25, 27.5)).toEqual(['1 micro weight in each handle (add 1)'])
    expect(powerblockSteps(null, 25)).toEqual(['Selector pin in the white rail (2nd)', 'Take the micro weights out of each handle'])
  })
})

describe('weight changes between sets', () => {
  const loads = { 'chest-supported-row': 25, 'oh-tri-ext': 15, chinup: 0, 'incline-db-press': 25 }

  it('waits for a change when a superset swaps PowerBlock weights', () => {
    const steps = [work('chest-supported-row'), rest, work('oh-tri-ext'), rest, work('chest-supported-row', 1)]
    expect(setupChange(steps, 0, loads, [], s)).toEqual({ key: 'powerblock', from: null, to: 25 })
    expect(setupChange(steps, 2, loads, [], s)).toEqual({ key: 'powerblock', from: 25, to: 15 })
    expect(setupChange(steps, 4, loads, [], s)).toEqual({ key: 'powerblock', from: 15, to: 25 })
  })

  it('skips the wait when the weight is already right or nothing is loaded', () => {
    const steps = [work('incline-db-press'), rest, work('chinup'), rest, work('incline-db-press', 1)]
    expect(setupChange(steps, 2, loads, [], s)).toBeNull()
    expect(setupChange(steps, 4, loads, [], s)).toBeNull()
  })

  it('goes from the warm-up weight to the working weight', () => {
    const steps = [{ kind: 'warmup' as const, slot: slot('incline-db-press'), pct: 0.6 }, rest, work('incline-db-press')]
    const c = setupChange(steps, 2, { 'incline-db-press': 30 }, [], s)
    expect(c?.to).toBe(30)
    expect(c?.from).toBeLessThan(30)
  })

  it('uses the weight actually logged for a set already done', () => {
    const steps = [work('incline-db-press'), rest, work('incline-db-press', 1)]
    const logs = [{ sessionId: 1, exerciseId: 'incline-db-press', setIndex: 0, load: 20, reps: 10, rir: 1, at: 0 }]
    expect(setupChange(steps, 2, { 'incline-db-press': 25 }, logs, s)).toEqual({ key: 'powerblock', from: 20, to: 25 })
  })
})

describe('leaving the micro weights in', () => {
  const kept = { ...DEFAULT_SETTINGS, pbMicro: 1 }

  it('offers only the settings reached by moving the pin', () => {
    expect(powerblockSettings(1, [], 1)).toEqual([7.5, 17.5, 27.5, 37.5, 47.5])
    expect(powerblockSettings(1, [], 0)).toEqual([5, 15, 25, 35, 45])
    expect(powerblockSettings(2, [], 2)).toEqual([10, 20, 30, 40, 50, 60, 70])
    expect(stepUp('powerblock', kept, 17.5)).toBe(27.5)
  })

  it('keeps one in each handle for saved settings from before the choice existed', () => {
    expect(migrateSettings({}).pbMicro).toBe(1)
    expect(migrateSettings({ pbMicro: null }).pbMicro).toBeNull()
    expect(migrateSettings({ pbMicro: 2 }).pbMicro).toBe(2)
  })

  it('moves a saved weight onto the pin-only settings', () => {
    expect(onGrid('db-bench', kept, 30)).toBe(27.5)
    expect(onGrid('db-bench', kept, 20)).toBe(17.5)
    expect(onGrid('chinup', kept, 0)).toBe(0)
  })

  it('never changes the micro weights between sets', () => {
    expect(powerblockSteps(17.5, 27.5)).toEqual(['Selector pin in the white rail (2nd)'])
    expect(powerblockSteps(27.5, 7.5)).toEqual(['Selector pin out (handle only)'])
  })

  it('warms up lighter than the working weight', () => {
    const w = warmLoadOf(exercise('incline-db-press'), 0.75, { 'incline-db-press': 17.5 }, kept)
    expect(w).toBe(7.5)
  })

  it('builds reps before a compound PowerBlock lift jumps 10 lb', () => {
    expect(bigJump(exercise('db-bench'), kept, 17.5)).not.toBeNull()
    expect(bigJump(exercise('db-bench'), DEFAULT_SETTINGS, 17.5)).toBeNull()
  })

  it('starts the presses light', () => {
    expect(exercise('db-bench').startLoad).toBeLessThanOrEqual(20)
    expect(onGrid('db-bench', kept, exercise('db-bench').startLoad)).toBe(17.5)
  })
})

describe('keeping the micro weights that are in the handles', () => {
  const log = (exerciseId: string, load: number) => ({ exerciseId, load })

  it('reads them from the last PowerBlock set', () => {
    expect(microInHandles([log('db-bench', 17.5), log('db-shoulder-press', 30)])).toBe(2)
    expect(microInHandles([log('db-row', 25), log('chinup', 0)])).toBe(0)
    expect(microInHandles([log('chinup', 0)])).toBeNull()
    expect(microInHandles([])).toBeNull()
  })

  it('moves only the PowerBlock weights onto that grid', () => {
    const two = { ...s, pbMicro: 2 }
    const out = fitToHandles({ 'db-shoulder-press': 17.5, 'db-bench': 30, chinup: 0 }, two)
    expect(out['db-shoulder-press']).toBe(20)
    expect(out['db-bench']).toBe(30)
    expect(out.chinup).toBe(0)
    // from 30 to the shoulder press is then only the pin
    expect(powerblockSteps(30, out['db-shoulder-press'])).toEqual(['Selector pin in the black rail (1st)'])
  })
})
