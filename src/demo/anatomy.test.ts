import { describe, expect, it } from 'vitest'
import { isValidElement, type ReactElement, type ReactNode } from 'react'
import { EXERCISES } from '../domain/exercises'
import type { DemoKey } from '../domain/types'
import { DEMO_WATCH, gripOf, shades } from './anatomy'
import { drawDemo } from './Demo'
import { POSES } from './poses'

const flat = (n: ReactNode[]): ReactElement<Record<string, unknown>>[] => n.filter(isValidElement) as ReactElement<Record<string, unknown>>[]

describe('muscle shading and grips', () => {
  it('curls: biceps working, forearms helping, triceps resting', () => {
    expect(shades({ primary: ['biceps'], secondary: ['forearms'] })).toEqual({ biceps: 'work', forearms: 'help', triceps: 'rest' })
  })
  it('rear delts show on the shoulder', () => {
    expect(shades({ primary: ['reardelts'], secondary: ['back'] })).toEqual({ shoulders: 'work', back: 'help' })
  })
  it('hammer curls use a thumbs-up grip on the curl animation', () => {
    const ham = EXERCISES['hammer-curl']
    const ez = EXERCISES['ez-curl']
    expect(gripOf(ham)).toBe('neutral')
    expect(gripOf(ez)).toBe('up')
  })

  for (const ex of Object.values(EXERCISES)) {
    it(`${ex.id}: draws with shading, a grip and the joint ring`, () => {
      const plain = flat(drawDemo({ ...ex, primary: [], secondary: [] }, 0.5))
      const full = flat(drawDemo(ex, 0.5, true))
      expect(full.length).toBeGreaterThan(plain.length)
      const ring = full.filter((e) => e.props.stroke === '#8ec5ff')
      const sideView = ex.demo !== 'lateral-raise' && ex.demo !== 'forearm-rotation'
      expect(ring.length).toBe(sideView && (ex.watch ?? DEMO_WATCH[ex.demo]).joint ? 1 : 0)
    })
  }

  it('every side-view animation rings a joint that exists', () => {
    for (const k of Object.keys(POSES) as DemoKey[]) {
      const w = DEMO_WATCH[k]
      if (!w.joint || k === 'lateral-raise' || k === 'forearm-rotation') continue
      expect(POSES[k](0.3).j[w.joint]).toBeDefined()
    }
  })
})
