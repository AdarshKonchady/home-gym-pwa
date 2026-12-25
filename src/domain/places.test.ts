import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, migrateSettings } from './defaults'
import { canDo, loadSteps, setupHint, stepUp } from './equipment'
import { BUILT_IN_EXERCISES, exercise } from './exercises'
import { candidateFor } from './focus'
import { GUIDES } from './guide'
import { initialState, onGrid } from './overload'
import { APARTMENT, atPlace, HOME, validPlaces } from './places'
import { ARMS_LEGS_DAYS, day, isExtraDay, nextArmsLegs, plannedDay, plannedRows, ROTATION } from './program'
import { fitSession } from './timefit'
import type { Settings } from './types'

const home = migrateSettings({ setupDone: true, pbMicro: 1 })
const apt: Settings = atPlace({ ...home, placeId: 'apartment' })

describe('gyms away from home', () => {
  it('settings saved before gyms existed get the apartment gym and stay at home', () => {
    const { places: _p, placeId: _i, ...old } = DEFAULT_SETTINGS
    const s = migrateSettings({ ...old, pbHidden: [50], plates: { '5': 4 } })
    expect(s.placeId).toBe(HOME)
    expect(s.places).toEqual([APARTMENT])
    expect(s.pbHidden).toEqual([50])
    expect(s.plates).toEqual({ '5': 4 })
    expect(atPlace(s)).toBe(s)
  })
  it('a removed gym stays removed, and an unknown current gym falls back to home', () => {
    expect(migrateSettings({ places: [], placeId: 'apartment' })).toMatchObject({ places: [], placeId: HOME })
  })
  it('repairs broken places and never saves the worked-out dumbbells', () => {
    expect(validPlaces([{ id: 'home' }, null, { id: 'x', dumbbells: { min: 'a', max: 1, step: 0 } }])).toEqual([
      { id: 'x', name: 'Gym', gear: {}, dumbbells: { min: 5, max: 5, step: 1, hidden: [] } }])
    expect(migrateSettings(apt).dumbbells).toBeUndefined()
  })
  it('uses the rack, skips missing pairs, and leaves home gear untouched', () => {
    expect(loadSteps('powerblock', apt)).toEqual([5, 10, 15, 20, 25, 30, 35, 40, 45, 50])
    const some = atPlace({ ...home, placeId: 'a', places: [{ ...APARTMENT, id: 'a', dumbbells: { min: 5, max: 30, step: 5, hidden: [15] } }] })
    expect(stepUp('powerblock', some, 10)).toBe(20)
    expect(stepUp('powerblock', some, 30)).toBe(30)
    expect(setupHint('powerblock', apt, 20)).not.toMatch(/PowerBlock/)
    expect(home.gear).toEqual({})
    expect(loadSteps('powerblock', home)).toEqual([7.5, 17.5, 27.5, 37.5, 47.5])
  })
  it('a gym without dumbbells offers no dumbbell moves', () => {
    const bare = atPlace({ ...home, placeId: 'a', places: [{ ...APARTMENT, id: 'a', dumbbells: null }] })
    expect(canDo(exercise('goblet-squat'), bare)).toBe(false)
    expect(canDo(exercise('close-grip-pushup'), bare)).toBe(true)
  })
  it('every day is doable at the apartment, with nothing dropped but small shoulder work', () => {
    for (const id of [...ROTATION, 'arms', ...ARMS_LEGS_DAYS.map((d) => d.id)]) {
      const rows = plannedRows(id, apt)
      for (const r of rows) if (r.slot) expect(canDo(exercise(r.slot.exerciseId), apt), r.slot.exerciseId).toBe(true)
      expect(rows.filter((r) => !r.slot).map((r) => r.from).filter((x) => x !== 'rear-delt-fly'), id).toEqual([])
      const ids = rows.flatMap((r) => (r.slot ? [r.slot.exerciseId] : []))
      expect(new Set(ids).size, id).toBe(ids.length)
      for (const s of plannedDay(id, apt).slots) expect(loadSteps(exercise(s.exerciseId).load, apt)).toContain(onGrid(s.exerciseId, apt, initialState(s, apt).load))
    }
  })
})

describe('arms + legs days', () => {
  it('go A, B, C, A and never count as part of the rotation', () => {
    expect([undefined, 'al-a', 'al-b', 'al-c'].map((x) => nextArmsLegs(x))).toEqual(['al-a', 'al-b', 'al-c', 'al-a'])
    for (const d of ARMS_LEGS_DAYS) expect(isExtraDay(d.id)).toBe(true)
  })
  it('train biceps, triceps and legs every time and fit about 30 minutes, at home and away', () => {
    for (const s of [home, apt]) for (const d of ARMS_LEGS_DAYS) {
      const plan = fitSession(plannedDay(d.id, s), 30)
      const done = plan.blocks.flatMap((b) => b.items).map((x) => exercise(x.exerciseId))
      expect(plan.tooShort, d.id).toBe(false)
      expect(plan.estimatedSec).toBeLessThanOrEqual(1800)
      for (const m of ['biceps', 'triceps'] as const) expect(done.some((e) => e.primary.includes(m)), `${d.id} ${m}`).toBe(true)
      expect(done.some((e) => e.primary.some((m) => m === 'quads' || m === 'hamstrings')), d.id).toBe(true)
      expect(plan.deferred, d.id).toEqual([])
    }
  })
  it('picking Upper from an arms + legs day offers a real upper day', () => {
    const week = { 0: null, 1: 'al-a', 2: null, 3: null, 4: 'upper-b', 5: null, 6: null }
    expect(candidateFor('upper', week, 1, ROTATION, day)).toEqual({ id: 'upper-b', from: 4 })
  })
})

it('every built-in move has a plain guide', () => {
  for (const e of BUILT_IN_EXERCISES) {
    expect(GUIDES[e.id], e.id).toBeDefined()
    expect(GUIDES[e.id].steps.length, e.id).toBeGreaterThanOrEqual(3)
    for (const x of e.swaps) expect(exercise(x)).toBeDefined()
  }
})
