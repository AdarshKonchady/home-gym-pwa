import { afterEach, describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, migrateSettings } from './defaults'
import { exercise } from './exercises'
import { LEG_LEVELS, levelAdvice, levelDay, type LegSession } from './levels'
import { initialState } from './overload'
import { APARTMENT, atPlace } from './places'
import { day, plannedRows, setLegLevel, setProgramOverrides } from './program'
import { fitSession, naturalMinutes } from './timefit'
import type { LegLevel, Slot } from './types'

const apt = atPlace(migrateSettings({ ...DEFAULT_SETTINGS, places: [APARTMENT], placeId: 'apartment' }))
afterEach(() => { setLegLevel('hard'); setProgramOverrides({}) })

describe('legs levels', () => {
  it('easy needs no weights, so nothing has to be gripped', () => {
    for (const id of ['lower-a', 'lower-b']) for (const s of levelDay(id, 'easy')!.slots) expect(exercise(s.exerciseId).load, s.exerciseId).toBe('bodyweight')
  })
  it('easy and medium leave out Bulgarian split squats; hard keeps them', () => {
    for (const l of ['easy', 'medium'] as const) { setLegLevel(l); for (const id of ['lower-a', 'lower-b']) expect(day(id).slots.map((s) => s.exerciseId)).not.toContain('split-squat') }
    setLegLevel('hard')
    expect(day('lower-a').slots[0].exerciseId).toBe('split-squat')
  })
  it('only legs days change', () => {
    const before = day('upper-a').slots
    setLegLevel('easy')
    expect(day('upper-a').slots).toEqual(before)
  })
  it('every move of every level can be done in the apartment gym', () => {
    for (const { id: l } of LEG_LEVELS.slice(0, 2)) { setLegLevel(l); for (const id of ['lower-a', 'lower-b']) expect(plannedRows(id, apt).filter((r) => r.why), `${l} ${id}`).toEqual([]) }
  })
  it('fits half an hour with every exercise, and has no back-to-back sets or padded rests', () => {
    for (const { id: l } of LEG_LEVELS.slice(0, 2)) {
      setLegLevel(l)
      for (const id of ['lower-a', 'lower-b']) {
        const t = day(id), p = fitSession(t, Math.min(30, naturalMinutes(t)))
        expect(p.deferred, `${l} ${id}`).toEqual([])
        expect(p.estimatedSec).toBeLessThanOrEqual(30 * 60)
        expect(p.blocks.every((b) => b.items.length === 1), `${l} ${id}`).toBe(true)
        expect(Math.max(...p.blocks.map((b) => b.restSec))).toBe(90)
      }
    }
  })
  it('a day the user edited stays as edited', () => {
    setProgramOverrides({ 'lower-a': { slots: [{ exerciseId: 'goblet-squat', sets: 2, repMin: 8, repMax: 12, restSec: 60 }] } })
    setLegLevel('easy')
    expect(day('lower-a').slots.map((s) => s.exerciseId)).toEqual(['goblet-squat'])
  })
  it('medium starts light', () => {
    setLegLevel('medium')
    const step = day('lower-b').slots[0]
    expect(initialState(step, apt).load).toBe(5)
  })
})

describe('when to change level', () => {
  const slot: Slot = { exerciseId: 'sit-stand', sets: 2, repMin: 8, repMax: 12, restSec: 90 }
  const x = (level: LegLevel | undefined, reps: number[], rir = 2, skipped?: string[]): LegSession =>
    ({ plan: { level, blocks: [{ items: [slot], sets: 2, restSec: 90 }] }, skipped, logs: reps.map((r) => ({ exerciseId: 'sit-stand', reps: r, rir })) })
  it('up after two strong sessions in a row, not one', () => {
    expect(levelAdvice('easy', [x('easy', [12, 12])])).toBeNull()
    expect(levelAdvice('easy', [x('easy', [12, 12]), x('easy', [12, 12])])?.to).toBe('medium')
  })
  it('not when a set fell short, was all-out, or was skipped', () => {
    const good = x('easy', [12, 12])
    expect(levelAdvice('easy', [x('easy', [12, 11]), good])).toBeNull()
    expect(levelAdvice('easy', [x('easy', [12, 12], 1), good])).toBeNull()
    expect(levelAdvice('easy', [x('easy', [12]), good])).toBeNull()
  })
  it('down after a session that was too much, and never below easy', () => {
    expect(levelAdvice('hard', [x(undefined, [8, 6], 0, ['sl-rdl', 'goblet-squat'])])?.to).toBe('medium')
    expect(levelAdvice('medium', [x('medium', [6, 5], 0)])?.to).toBe('easy')
    expect(levelAdvice('easy', [x('easy', [5, 5], 0)])).toBeNull()
  })
  it('sessions at another level don’t count', () => {
    expect(levelAdvice('medium', [x('easy', [12, 12]), x('easy', [12, 12])])).toBeNull()
  })
})
