// Checks the 3D figure's poses in Node: every exercise has one, and the rig can reach what each pose asks for.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { BUILT_IN_EXERCISES as EXERCISES } from '../domain/exercises'

const dir = fileURLToPath(new URL('../../public/fig/', import.meta.url))
const load = (f: string) => import(/* @vite-ignore */ dir + f)

const { makeBody } = await load('core.js')
const { makeView } = await load('scene.js')
const { POSES } = await load('poses.js')
const body = makeBody(JSON.parse(readFileSync(dir + 'body.json', 'utf8')))

describe('3D figure', () => {
  it('has a pose for every exercise', () => {
    for (const ex of EXERCISES) expect(POSES, ex.id).toHaveProperty([ex.demo])
  })

  it('reaches every hand and foot target through the rep, with the limbs on the right sides', () => {
    for (const ex of EXERCISES) {
      const v = makeView(body, ex.demo, ex)
      for (const u of [0, 0.25, 0.5, 0.75]) {
        const spec = v.update(u)
        const at = `${ex.id} at ${u}`
        for (const s of ['L', 'R']) {
          if (spec.arms) expect(v.joint('hand', s).distanceTo(spec.arms[s].hand), at + ' hand ' + s).toBeLessThan(1)
          if (spec.legs) expect(v.joint('ankle', s).distanceTo(spec.legs[s].ankle), at + ' ankle ' + s).toBeLessThan(0.35)
        }
        const shoulders = v.joint('sh', 'L').x - v.joint('sh', 'R').x
        if (spec.arms) {
          const hands = spec.arms.L.hand.x - spec.arms.R.hand.x
          if (Math.abs(hands) > 0.3) expect(Math.sign(hands), at + ' arms crossed').toBe(Math.sign(shoulders))
        }
        for (const p of v.fig.pos) expect(Number.isFinite(p.x + p.y + p.z), at).toBe(true)
      }
    }
  })
})
