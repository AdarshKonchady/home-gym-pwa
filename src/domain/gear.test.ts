import { describe, expect, it } from 'vitest'
import { barLoads, handleLoads, hasGear, missingGear, plateKg, powerblockGaps, powerblockSettings } from './equipment'
import { exercise } from './exercises'
import { initialState, nextTarget } from './overload'
import { day, plannedDay, scheduleWeek, tricepsLoad } from './program'
import { fitSession, mainLifts, planSets } from './timefit'
import { MUSCLES, weeklyVolume } from './volume'
import { DEFAULT_SETTINGS, migrateSettings } from './defaults'
import type { Settings, SetLog, Slot } from './types'

const settings: Settings = { ...DEFAULT_SETTINGS, defaultMinutes: 60, voice: false, setupDone: true }
const logs = (load: number, reps: number[], rir: number[]): SetLog[] =>
  reps.map((r, i) => ({ sessionId: 1, exerciseId: 'x', setIndex: i, load, reps: r, rir: rir[i], at: 0 }))
const ids = (t: { slots: Slot[] }) => t.slots.map((s) => s.exerciseId)

describe('custom equipment', () => {
  it('pound plates convert to kg and still go on a bar in pairs', () => {
    expect(plateKg('5lb')).toBe(2.27)
    expect(barLoads({ '5lb': 2 })).toEqual([0, 4.54])
    expect(barLoads({ '5lb': 1 })).toEqual([0])
  })
  it('a pair of spin-lock handles shares plates out in pairs; a single handle takes any mix', () => {
    expect(handleLoads(settings.plates, 2)).toEqual([0, 2.5, 5, 7.5, 10])
    expect(handleLoads(settings.plates, 1)).toEqual([0, 2.5, 5, 7.5, 10, 12.5, 15, 17.5, 20])
  })
  it('hidden PowerBlock settings show up as gaps', () => {
    expect(powerblockSettings(1, [12.5])).not.toContain(12.5)
    expect(powerblockGaps(1, [12.5])).toContain('10→15')
  })
  it('no handles listed means handle moves need gear', () => {
    expect(hasGear({ ...settings, handles: 0 }, 'handles')).toBe(false)
    expect(missingGear(exercise('forearm-rotation'), { ...settings, handles: 0 })).toEqual(['handles'])
  })
  it('without a power tower the plan swaps pull-ups and chin-ups for rows that need no tower', () => {
    const noTower: Settings = { ...settings, gear: { tower: false } }
    for (const id of ['upper-a', 'upper-b', 'lower-a', 'lower-b']) {
      const t = plannedDay(id, noTower)
      expect(t.slots.every((s) => missingGear(exercise(s.exerciseId), noTower).length === 0)).toBe(true)
      expect(t.extras.every((s) => missingGear(exercise(s.exerciseId), noTower).length === 0)).toBe(true)
    }
    expect(ids(plannedDay('upper-a', noTower))).toContain('chest-supported-row')
    expect(ids(plannedDay('upper-b', noTower))).toContain('db-row')
  })
  it('care mode swaps out dips and skull crushers', () => {
    const t = plannedDay('upper-a', { ...settings, care: true })
    expect(ids(t)).not.toContain('dips')
    expect(ids(plannedDay('upper-b', { ...settings, care: true }))).not.toContain('skull-crusher')
  })
})

describe('weighted bodyweight moves', () => {
  const dips: Slot = { exerciseId: 'dips', sets: 3, repMin: 8, repMax: 12, restSec: 120 }
  it('dips add weight once every set is at the top', () => {
    const p = nextTarget(initialState(dips, settings), dips, logs(0, [12, 12, 12], [1, 1, 1]), settings)
    expect(p.load).toBeGreaterThan(0)
  })
  it('with triceps care on, dips only ever add reps', () => {
    const care = { ...settings, care: true }
    const p = nextTarget(initialState(dips, care), dips, logs(0, [12, 12, 12], [1, 1, 1]), care)
    expect(p.load).toBe(0)
    expect(p.repGoal[0]).toBe(13)
  })
})

describe('the week around foosball', () => {
  it('puts the four days on the chosen weekdays in order', () => {
    const w = scheduleWeek([1, 2, 4, 5])
    expect([w[1], w[2], w[4], w[5]]).toEqual(['upper-a', 'lower-a', 'upper-b', 'lower-b'])
    expect(w[0]).toBeNull()
  })
  it('keeps the day hardest on the triceps off foosball nights and the day before', () => {
    const w = scheduleWeek([1, 2, 4, 5], [2])
    expect(new Set(Object.values(w).filter(Boolean)).size).toBe(4)
    const hardest = ['upper-a', 'lower-a', 'upper-b', 'lower-b'].sort((x, y) => tricepsLoad(day(y)) - tricepsLoad(day(x)))[0]
    expect(w[1]).not.toBe(hardest)
    expect(w[2]).not.toBe(hardest)
  })
  it('puts a lower day on a game night when one fits', () => {
    const w = scheduleWeek([1, 2, 4, 5], [2])
    expect(w[2]?.startsWith('lower')).toBe(true)
  })
  it('works for any four days', () => {
    const w = scheduleWeek([0, 3, 5, 6], [5])
    expect(Object.values(w).filter(Boolean).sort()).toEqual(['lower-a', 'lower-b', 'upper-a', 'upper-b'])
  })
})

describe('weekly volume', () => {
  it('the base program trains every muscle group, and the triceps get at least 10 sets', () => {
    const v = weeklyVolume(['upper-a', 'lower-a', 'upper-b', 'lower-b'].map(day))
    for (const [m] of MUSCLES) expect(v[m]).toBeGreaterThan(0)
    expect(v.triceps).toBeGreaterThanOrEqual(10)
  })
})

describe('session-length safety', () => {
  it('when a big lift waits for another day, small lifts only fill the minutes left after every big lift', () => {
    for (const id of ['upper-a', 'lower-a', 'upper-b', 'lower-b']) {
      for (let m = 20; m <= 90; m += 5) {
        const p = fitSession(day(id), m)
        const compoundWaiting = p.deferred.some((s) => exercise(s.exerciseId).kind === 'compound')
        const isCompoundBlock = (b: (typeof p.blocks)[number]) => b.items.some((s) => exercise(s.exerciseId).kind === 'compound')
        if (compoundWaiting) {
          const firstSmall = p.blocks.findIndex((b) => !isCompoundBlock(b))
          if (firstSmall >= 0) expect(p.blocks.slice(firstSmall).some(isCompoundBlock)).toBe(false)
        }
        // a main lift stays, or on a short day its two-legged version stands in for it
        const kept = (x: string) => [x, ...(p.swapped ?? []).filter((w) => w.from === x).map((w) => w.to)]
        expect(mainLifts(day(id)).every((x) => p.blocks.some((b) => b.items.some((s) => kept(x).includes(s.exerciseId))))).toBe(true)
        expect(planSets(p)).toBeGreaterThan(0)
      }
    }
  })
})

describe('saved settings', () => {
  it('fills in new fields and repairs impossible values', () => {
    const s = migrateSettings({ trainDays: [1, 2], carePhase: 'bogus' as never, handles: 5, plates: { '10': 2 } })
    expect(s.trainDays).toEqual(DEFAULT_SETTINGS.trainDays)
    expect(s.carePhase).toBe('calm')
    expect(s.handles).toBe(2)
    expect(s.plates).toEqual({ '10': 2 })
    expect(s.foosballDays).toEqual([])
    expect(s.customGear).toEqual([])
  })
  it('keeps valid choices', () => {
    const s = migrateSettings({ trainDays: [0, 2, 4, 6], foosballDays: [3, 3, 9], carePhase: 'speed' })
    expect(s.trainDays).toEqual([0, 2, 4, 6])
    expect(s.foosballDays).toEqual([3])
    expect(s.carePhase).toBe('speed')
  })
  it('sessions default to 30 minutes, and the old 45-minute default moves to 30 once', () => {
    expect(DEFAULT_SETTINGS.defaultMinutes).toBe(30)
    expect(migrateSettings({ defaultMinutes: 45 }).defaultMinutes).toBe(30)
    expect(migrateSettings({ defaultMinutes: 60 }).defaultMinutes).toBe(60)
    const kept = migrateSettings({ defaultMinutes: 45, minutesV: 2 })
    expect(kept.defaultMinutes).toBe(45)
    expect(migrateSettings({ defaultMinutes: 7 }).defaultMinutes).toBe(20)
  })
})
