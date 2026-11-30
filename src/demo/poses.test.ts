import { describe, expect, it } from 'vitest'
import type { DemoKey } from '../domain/types'
import { THIGH, TORSO, type Pt } from './geometry'
import { POSES } from './poses'

const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1])

describe('exercise animations stay anatomically consistent', () => {
  const keys = (Object.keys(POSES) as DemoKey[]).filter((k) => k !== 'lateral-raise')
  for (const k of keys) {
    it(`${k}: torso and thigh keep their length through the whole rep`, () => {
      for (let u = 0; u < 1; u += 0.02) {
        const { j } = POSES[k](u)
        expect(Math.abs(dist(j.hip, j.sh) - TORSO)).toBeLessThan(2)
        expect(Math.abs(dist(j.hip, j.knee) - THIGH)).toBeLessThan(3)
        for (const v of [j.sh, j.hip, j.elbow, j.hand, j.knee, j.ankle]) expect(Number.isFinite(v[0]) && Number.isFinite(v[1])).toBe(true)
      }
    })
  }
})
