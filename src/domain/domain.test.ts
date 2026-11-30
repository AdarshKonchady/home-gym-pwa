import { describe, expect, it } from 'vitest'
import { barLoads, legLoads, powerblockSettings, stepUp, stepDown, platesPerSide, formatLoad } from './equipment'
import { exercise } from './exercises'
import { nextTarget, initialState } from './overload'
import { DAYS, day } from './program'
import { fitSession, planSets, shortestMinutes, mainLifts, MIN_COMPOUND_REST, sameLiftRest } from './timefit'
import { DEFAULT_SETTINGS } from './defaults'
import type { Settings, SetLog, Slot } from './types'

const settings: Settings = { ...DEFAULT_SETTINGS, defaultMinutes: 60, voice: false, care: false, setupDone: true }

const logs = (load: number, reps: number[], rir: number[]): SetLog[] =>
  reps.map((r, i) => ({ sessionId: 1, exerciseId: 'x', setIndex: i, load, reps: r, rir: rir[i], at: 0 }))

describe('equipment', () => {
  it('Stage 1 PowerBlocks run 5–50 lb per hand', () => {
    const s = powerblockSettings(1)
    expect(s[0]).toBe(5)
    expect(s[s.length - 1]).toBe(50)
    expect(s).toContain(27.5)
  })
  it('bar loads use plates in pairs: 4×2.5 + 2×5 kg -> 0..20 in 5 kg steps', () => {
    expect(barLoads(settings.plates)).toEqual([0, 5, 10, 15, 20])
  })
  it('leg attachment can use any plate combination', () => {
    expect(legLoads(settings.plates)).toEqual([0, 2.5, 5, 7.5, 10, 12.5, 15, 17.5, 20])
  })
  it('steps up and down to real settings and stops at the cap', () => {
    expect(stepUp('powerblock', settings, 47.5)).toBe(50)
    expect(stepUp('powerblock', settings, 50)).toBe(50)
    expect(stepDown('powerblock', settings, 15)).toBe(10)
    expect(stepUp('ezbar', settings, 5)).toBe(10)
  })
  it('shows plates per side and bar loads without a known bar weight', () => {
    expect(platesPerSide(settings.plates, 15)).toBe('5 + 2.5 kg per side')
    expect(formatLoad('ezbar', settings, 5)).toBe('Bar + 5 kg')
    expect(formatLoad('ezbar', { ...settings, ezKg: 8 }, 5)).toBe('13 kg')
  })
})

describe('overload engine', () => {
  const bench: Slot = { exerciseId: 'db-bench', sets: 3, repMin: 6, repMax: 10, restSec: 150 }
  const curl: Slot = { exerciseId: 'ez-curl', sets: 3, repMin: 8, repMax: 12, restSec: 75 }
  const pull: Slot = { exerciseId: 'pullup', sets: 3, repMin: 6, repMax: 10, restSec: 150 }

  it('rule 1: every set at the top with RIR ≥ 1 adds the smallest step and resets reps', () => {
    const s = nextTarget(initialState(bench, settings), bench, logs(40, [10, 10, 10], [2, 1, 1]), settings)
    expect(s.load).toBe(45)
    expect(s.repGoal).toEqual([6, 6, 6])
  })
  it('top of range but RIR 0 does not add load', () => {
    const s = nextTarget(initialState(bench, settings), bench, logs(40, [10, 10, 10], [1, 1, 0]), settings)
    expect(s.load).toBe(40)
  })
  it('rule 2: inside the range keeps load and targets +1 rep on the weakest set', () => {
    const s = nextTarget(initialState(bench, settings), bench, logs(40, [9, 8, 7], [1, 1, 1]), settings)
    expect(s.load).toBe(40)
    expect(s.repGoal).toEqual([9, 8, 8])
  })
  it('rule 3+4: two stalled sessions drop the load about 10%', () => {
    const p0 = { ...initialState(bench, settings), load: 40, lastTotalReps: 18 }
    const p1 = nextTarget(p0, bench, logs(40, [7, 6, 5], [0, 0, 0]), settings)
    expect(p1.load).toBe(40)
    expect(p1.stallCount).toBe(1)
    const p2 = nextTarget(p1, bench, logs(40, [7, 6, 5], [0, 0, 0]), settings)
    expect(p2.load).toBeLessThanOrEqual(36)
    expect(p2.load).toBeGreaterThanOrEqual(35)
    expect(p2.resets).toBe(1)
  })
  it('bars with a modest jump need two top-of-range sessions in a row before adding plates', () => {
    const fine: Settings = { ...settings, ezKg: 10, plates: { '1.25': 4, '2.5': 4, '5': 2 } }
    const p1 = nextTarget({ ...initialState(curl, fine), load: 20 }, curl, logs(20, [12, 12, 12], [1, 1, 1]), fine)
    expect(p1.load).toBe(20)
    expect(p1.topStreak).toBe(1)
    const p2 = nextTarget(p1, curl, logs(20, [12, 12, 12], [1, 1, 1]), fine)
    expect(p2.load).toBe(22.5)
  })
  it('a big relative jump builds reps first, then moves up', () => {
    const heavy: Settings = { ...settings, ezKg: 7 }
    const p1 = nextTarget({ ...initialState(curl, heavy), load: 5 }, curl, logs(5, [12, 12, 12], [1, 1, 1]), heavy)
    expect(p1.load).toBe(5)
    expect(p1.repGoal[0]).toBe(14)
    expect(p1.note).toMatch(/Reps first/)
    let p = p1
    for (const r of [14, 16, 18, 20]) p = nextTarget(p, curl, logs(5, [r, r, r], [1, 1, 1]), heavy)
    expect(p.load).toBe(10)
    expect(p.repGoal).toEqual([8, 8, 8])
  })
  it('at the 50 lb cap the rep ceiling stretches instead of the load', () => {
    const p = nextTarget({ ...initialState(bench, settings), load: 50 }, bench, logs(50, [10, 10, 10], [1, 1, 1]), settings)
    expect(p.load).toBe(50)
    expect(Math.min(...p.repGoal)).toBeGreaterThan(10)
  })
  it('pull-ups add weight once every set reaches the top', () => {
    const p = nextTarget(initialState(pull, settings), pull, logs(0, [10, 10, 10], [1, 1, 1]), settings)
    expect(p.load).toBeGreaterThan(0)
    expect(p.repGoal).toEqual([6, 6, 6])
    expect(p.note).toMatch(/Add weight/)
  })
  it('pure bodyweight lifts progress by reps', () => {
    const push: Slot = { exerciseId: 'close-grip-pushup', sets: 3, repMin: 8, repMax: 15, restSec: 90 }
    const p = nextTarget(initialState(push, settings), push, logs(0, [15, 15, 15], [1, 1, 1]), settings)
    expect(p.load).toBe(0)
    expect(p.repGoal[0]).toBe(16)
  })
})

describe('session-length fitting', () => {
  const ua = day('upper-a')
  it('the full Upper A plan lands around an hour', () => {
    const p = fitSession(ua, 120)
    const full = fitSession(ua, 60)
    expect(full.blocks.length).toBeGreaterThanOrEqual(6)
    expect(planSets(full)).toBe(ua.slots.reduce((n, s) => n + s.sets, 0))
    expect(p.estimatedSec).toBeGreaterThan(full.estimatedSec)
  })
  it('every day fits in 20 minutes', () => {
    for (const d of DAYS) {
      const p = fitSession(d, 20)
      expect(p.tooShort).toBe(false)
      expect(p.estimatedSec).toBeLessThanOrEqual(20 * 60)
      expect(shortestMinutes(d)).toBeLessThanOrEqual(20)
    }
  })
  it('more time never means fewer sets', () => {
    for (const d of DAYS) {
      let last = 0
      for (let m = 20; m <= 120; m += 5) {
        const n = planSets(fitSession(d, m))
        expect(n).toBeGreaterThanOrEqual(last)
        last = n
      }
    }
  })
  it('fits within the chosen minutes', () => {
    for (const d of DAYS) for (let m = 20; m <= 120; m += 5) {
      expect(fitSession(d, m).estimatedSec).toBeLessThanOrEqual(m * 60)
    }
  })
  it('main lifts keep at least 3 sets, compound lifts 2:00 before their next set; isolation is cut before compounds', () => {
    for (const d of DAYS) for (let m = 20; m <= 120; m += 5) {
      const p = fitSession(d, m)
      const compoundBlocks = p.blocks.filter((b) => b.items.some((s) => exercise(s.exerciseId).kind === 'compound'))
      p.blocks.filter((b) => b.items.some((s) => mainLifts(d).includes(s.exerciseId))).forEach((b) => expect(b.sets).toBeGreaterThanOrEqual(3))
      compoundBlocks.forEach((b) => b.items.filter((s) => exercise(s.exerciseId).kind === 'compound')
        .forEach((s) => expect(sameLiftRest(b, s)).toBeGreaterThanOrEqual(MIN_COMPOUND_REST)))
      const main = mainLifts(d)
      p.deferred.forEach((s) => expect(main).not.toContain(s.exerciseId))
      // when a big lift waits, small lifts only use the minutes left after every compound block
      if (p.deferred.some((s) => exercise(s.exerciseId).kind === 'compound')) {
        const firstIso = p.blocks.findIndex((b) => b.items.every((s) => exercise(s.exerciseId).kind !== 'compound'))
        if (firstIso >= 0) expect(p.blocks.slice(firstIso).every((b) => b.items.every((s) => exercise(s.exerciseId).kind !== 'compound'))).toBe(true)
      }
    }
  })
  it('20 min Upper A pairs the big lifts and keeps both secondary presses and rows; small lifts take turns', () => {
    const p = fitSession(ua, 20)
    const kept = p.blocks.flatMap((b) => b.items.map((s) => s.exerciseId))
    expect(mainLifts(ua).every((id) => kept.includes(id))).toBe(true)
    expect(kept).toEqual(expect.arrayContaining(['db-shoulder-press', 'db-row']))
    expect(p.blocks[0].items.map((s) => s.exerciseId)).toEqual(['db-bench', 'pullup'])
    expect(p.deferred.map((s) => s.exerciseId)).toContain('ez-curl')
  })
  it('30 min keeps every Upper A and Upper B exercise, and at least 5 on legs days', () => {
    for (const id of ['upper-a', 'upper-b', 'lower-a', 'lower-b']) {
      const d = day(id)
      const p = fitSession(d, 30)
      const n = p.blocks.reduce((t, b) => t + b.items.length, 0)
      if (d.group === 'upper') expect(n).toBe(d.slots.length)
      else expect(n).toBeGreaterThanOrEqual(5)
      expect(p.estimatedSec).toBeLessThanOrEqual(30 * 60)
    }
  })
  it('short legs days swap a second one-legged lift for its two-legged version, and only when it buys more work', () => {
    const lb = day('lower-b')
    const p = fitSession(lb, 25)
    expect(p.swapped).toEqual([{ from: 'sl-rdl', to: 'db-rdl' }])
    const kept = p.blocks.flatMap((b) => b.items.map((s) => s.exerciseId))
    expect(kept).toContain('step-up')
    expect(kept).toContain('db-rdl')
    expect(kept).not.toContain('sl-rdl')
    expect(p.deferred.map((s) => s.exerciseId)).not.toContain('sl-rdl')
    expect(planSets(p)).toBeGreaterThanOrEqual(10)
    expect(planSets(fitSession(lb, 20))).toBeGreaterThanOrEqual(8)
    expect(fitSession(lb, 120).swapped).toBeUndefined()
    expect(fitSession(day('upper-a'), 25).swapped).toBeUndefined()
  })
  it('spare minutes on a short day go to small lifts, two at a time when they work different muscles', () => {
    for (const d of DAYS) for (const m of [20, 25, 30]) {
      const p = fitSession(d, m)
      expect(p.estimatedSec).toBeGreaterThan((m - 6) * 60)
    }
  })
  it('short sessions keep at least 2 sets of every lift they include', () => {
    for (const d of DAYS) for (const m of [20, 25, 30, 35]) {
      fitSession(d, m).blocks.forEach((b) => expect(b.sets).toBeGreaterThanOrEqual(2))
    }
  })
  it('paired lifts never share a prime mover, and paired compound lifts never share a movement pattern', () => {
    for (const d of DAYS) for (let m = 20; m <= 60; m += 5) {
      for (const b of fitSession(d, m).blocks.filter((x) => x.items.length > 1)) {
        const [a, c] = b.items.map((s) => exercise(s.exerciseId))
        expect(a.primary[0]).not.toBe(c.primary[0])
        if (a.kind === 'compound' && c.kind === 'compound') expect(a.pattern).not.toBe(c.pattern)
      }
    }
  })
  it('small lifts take turns: a lift carried from last time comes in ahead of today\'s own', () => {
    const ub = day('upper-b')
    const plain = fitSession(ub, 25)
    const curl = { exerciseId: 'ez-curl', sets: 2, repMin: 8, repMax: 12, restSec: 75 }
    const turn = fitSession(ub, 25, [curl])
    expect(plain.blocks.some((b) => b.items.some((s) => s.exerciseId === 'ez-curl'))).toBe(false)
    expect(turn.blocks.some((b) => b.items.some((s) => s.exerciseId === 'ez-curl'))).toBe(true)
    expect(turn.added).toContain('ez-curl')
    expect(turn.deferred.map((s) => s.exerciseId)).not.toContain('ez-curl')
    expect(turn.estimatedSec).toBeLessThanOrEqual(25 * 60)
  })
  it('long sessions add extras, then report spare time instead of filler sets', () => {
    const p = fitSession(ua, 120)
    expect(p.added.length).toBeGreaterThan(0)
    expect(p.spareMinutes).toBeGreaterThan(0)
  })
})
