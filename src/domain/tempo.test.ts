import { describe, expect, it } from 'vitest'
import { BUILT_IN_EXERCISES as exercises } from './exercises'
import { cueKey, cueWord, READY_SEC, setSecOf, spokenCue, SWITCH_SEC, tempoAt, tempoSegs } from './tempo'
import { tempoOf } from '../demo/anatomy'
import { lowerFirst, liftFirst } from '../demo/geometry'

const at = (t: number, order: 'lower' | 'lift' = 'lower', reps = 10, sides = 1, fast = false) => tempoAt(t, tempoSegs(order, fast), order, reps, sides)

describe('tempo clock', () => {
  it('reads the set out, counts 3-2-1, then starts the first rep', () => {
    expect(at(1).stage).toBe('intro')
    expect([at(READY_SEC - 2.9).count, at(READY_SEC - 1.5).count, at(READY_SEC - 0.1).count]).toEqual([3, 2, 1])
    const first = at(READY_SEC + 0.01)
    expect(first).toMatchObject({ stage: 'rep', rep: 1, kind: 'lower', beat: 1 })
  })

  it('runs lower 3 s, hold 1 s, lift 1 s for presses and squats', () => {
    const r = (s: number) => at(READY_SEC + s)
    expect([r(0.5).kind, r(1.5).kind, r(2.5).kind, r(3.5).kind, r(4.5).kind]).toEqual(['lower', 'lower', 'lower', 'hold', 'lift'])
    expect([r(0.5).beat, r(1.5).beat, r(2.5).beat]).toEqual([1, 2, 3])
    expect(r(5.2)).toMatchObject({ rep: 2, kind: 'lower' })
  })

  it('lifts first for pulls and curls', () => {
    const r = (s: number) => at(READY_SEC + s, 'lift')
    expect([r(0.5).kind, r(1.5).kind, r(2.5).kind]).toEqual(['lift', 'hold', 'lower'])
  })

  it('finishes after the last rep, with a pause to switch sides on one-sided moves', () => {
    const segs = tempoSegs('lower')
    expect(setSecOf(segs, 10)).toBe(50)
    expect(at(READY_SEC + 49.9).rep).toBe(10)
    expect(at(READY_SEC + 50).stage).toBe('done')
    expect(setSecOf(segs, 8, 2)).toBe(80 + SWITCH_SEC)
    expect(at(READY_SEC + 41, 'lower', 8, 2).stage).toBe('switch')
    expect(at(READY_SEC + 40 + SWITCH_SEC + 0.5, 'lower', 8, 2)).toMatchObject({ stage: 'rep', side: 2, rep: 1 })
  })

  it('says the rep number on the way up, never as the lowering starts', () => {
    const say = (s: number) => spokenCue(at(READY_SEC + s), 10)
    expect([say(0.1), say(1.1), say(2.1), say(3.1), say(4.1)]).toEqual(['Down', 'two', 'three', 'hold', 'Up, one'])
    expect(say(45 + 4.1)).toBe('Up, last one')
    expect(spokenCue(at(READY_SEC + 1.5, 'lower', 10, 1, true), 10, true)).toBe('Snap, one')
    expect(cueWord(at(READY_SEC + 1.5, 'lower', 10, 1, true), true)).toBe('Snap')
  })

  it('fires one cue per beat', () => {
    const keys = new Set<string>()
    for (let s = 0; s < 5; s += 0.05) keys.add(cueKey(at(READY_SEC + s)))
    expect(keys.size).toBe(5)
  })

  it('puts the figure where the cue says: down while lowering, up while lifting', () => {
    for (const ex of exercises) {
      const tempo = tempoOf(ex.demo)
      if (tempo === 'hold' || ex.hold) continue
      const order = tempo
      const pos = order === 'lift' ? liftFirst : lowerFirst
      const segs = tempoSegs(order, !!ex.fast)
      for (const seg of segs) {
        const start = segs.slice(0, segs.indexOf(seg)).reduce((t, s) => t + s.sec, 0)
        const a = tempoAt(READY_SEC + start + 0.05 * seg.sec, segs, order, 5)
        const b = tempoAt(READY_SEC + start + 0.95 * seg.sec, segs, order, 5)
        // lowerFirst runs 0 (start) to 1 (stretched); liftFirst runs 0 (start) to 1 (contracted)
        const moved = pos(b.u) - pos(a.u)
        const away = order === 'lower' ? seg.kind === 'lower' : seg.kind === 'lift'
        if (seg.kind === 'hold') expect(Math.abs(moved), `${ex.id} hold`).toBeLessThan(0.05)
        else if (away) expect(moved, `${ex.id} ${seg.kind}`).toBeGreaterThan(0.8)
        else expect(moved, `${ex.id} ${seg.kind}`).toBeLessThan(-0.8)
      }
    }
  })
})
