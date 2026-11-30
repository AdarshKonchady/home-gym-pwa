import type { ReactNode } from 'react'
import { lerp2, type Pt } from './geometry'

export const C = {
  bg: '#1b222c', floor: '#343d4a', shadow: '#12171e',
  skin: '#e8b084', skinFar: '#b07c58', skinLine: '#784a2e', hair: '#2c1e16',
  shirt: '#4084ff', shirtLine: '#183882', shorts: '#58606e', shortsFar: '#3c424e', shortsLine: '#1e222a',
  shoe: '#f0f3f6', shoeFar: '#aab0b8', sole: '#1e2228',
  eq: '#3c4452', eqHi: '#b0bac6', steel: '#8c96a4', accent: '#c8f25a', plate: '#2a303a',
}

let k = 0
const key = () => `e${k++}`

export function dot(p: Pt, r: number, fill: string, stroke?: string, sw = 1.5): ReactNode {
  return <circle key={key()} cx={p[0]} cy={p[1]} r={r} fill={fill} stroke={stroke} strokeWidth={stroke ? sw : undefined} />
}

export function line(a: Pt, b: Pt, w: number, color: string, cap: 'round' | 'butt' = 'round'): ReactNode {
  return <line key={key()} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={color} strokeWidth={w} strokeLinecap={cap} />
}

export function rect(c: Pt, w: number, h: number, fill: string, stroke?: string, r = 3, rot = 0): ReactNode {
  return (
    <rect key={key()} x={c[0] - w / 2} y={c[1] - h / 2} width={w} height={h} rx={r} fill={fill}
      stroke={stroke} strokeWidth={stroke ? 1.5 : undefined}
      transform={rot ? `rotate(${rot} ${c[0]} ${c[1]})` : undefined} />
  )
}

/** A limb segment that narrows from r1 to r2, with an optional outline. */
export function taper(a: Pt, b: Pt, r1: number, r2: number, fill: string, outline?: string, ow = 1.6): ReactNode[] {
  const out: ReactNode[] = []
  const poly = (ra: number, rb: number, f: string) => {
    const dx = b[0] - a[0], dy = b[1] - a[1]
    const n = Math.hypot(dx, dy) || 1
    const nx = -dy / n, ny = dx / n
    const pts = [[a[0] + nx * ra, a[1] + ny * ra], [b[0] + nx * rb, b[1] + ny * rb], [b[0] - nx * rb, b[1] - ny * rb], [a[0] - nx * ra, a[1] - ny * ra]]
    out.push(<polygon key={key()} points={pts.map((p) => p.join(',')).join(' ')} fill={f} />, dot(a, ra, f), dot(b, rb, f))
  }
  if (outline) poly(r1 + ow, r2 + ow, outline)
  poly(r1, r2, fill)
  return out
}

export type Prop = 'block' | 'block-v' | 'plate' | null

export function prop(kind: Prop, c: Pt, far: boolean): ReactNode[] {
  if (!kind) return []
  if (kind === 'plate') {
    return [dot(c, 15, far ? '#22272f' : C.plate, far ? '#59616c' : C.eqHi, 2), dot(c, 3, far ? '#59616c' : C.steel)]
  }
  const v = kind === 'block-v'
  const w = v ? 18 : 22, h = v ? 26 : 20
  const out = [rect(c, w, h, far ? '#2c323c' : C.eq, far ? '#6e7682' : C.eqHi, 3)]
  if (!far) out.push(v ? line([c[0] - 6, c[1]], [c[0] + 6, c[1]], 2, C.accent) : line([c[0], c[1] - 6], [c[0], c[1] + 6], 2, C.accent))
  return out
}

export interface Joints {
  sh: Pt; hip: Pt; elbow: Pt; hand: Pt; knee: Pt; ankle: Pt; toe: Pt
  fElbow?: Pt; fHand?: Pt; fKnee?: Pt; fAnkle?: Pt; fToe?: Pt
}

export interface Frame {
  j: Joints
  /** Unit vector the face points to. */
  face: Pt
  /** Chest direction, defaults to `face`. */
  chest?: Pt
  farOffset?: Pt
  prop?: Prop
  /** Draw the prop in the far hand too (false when that hand is bracing on a bench). */
  farProp?: boolean
  /** Prop position offset from the hand. */
  propAt?: Pt
  back?: ReactNode[]
  front?: ReactNode[]
}

/** Side-view person: skin, hair, tank top, shorts and shoes, far limbs shaded. */
export function person(f: Frame): ReactNode[] {
  const { j } = f
  const off = f.farOffset ?? [3, -3]
  const fo = (p: Pt): Pt => [p[0] + off[0], p[1] + off[1]]
  const out: ReactNode[] = [...(f.back ?? [])]
  const leg = (h: Pt, kn: Pt, a: Pt, t: Pt, far: boolean) => {
    const sk = far ? C.skinFar : C.skin
    out.push(...taper(h, kn, 10, 7, sk, C.skinLine), ...taper(kn, a, 7, 4.5, sk, C.skinLine), ...taper(lerp2(kn, a, 0.15), lerp2(kn, a, 0.55), 7.5, 6, sk))
    out.push(...taper(a, t, 5.5, 4, far ? C.shoeFar : C.shoe, C.sole, 1.4))
    out.push(...taper(h, lerp2(h, kn, 0.58), 12, 10, far ? C.shortsFar : C.shorts, C.shortsLine))
  }
  const arm = (s: Pt, e: Pt, w: Pt, far: boolean) => {
    const sk = far ? C.skinFar : C.skin
    out.push(...taper(s, e, 7.5, 5.8, sk, C.skinLine), ...taper(e, w, 5.8, 4.3, sk, C.skinLine))
  }
  const hand = (w: Pt, far: boolean) => out.push(dot(w, 5.6, C.skinLine), dot(w, 4.4, far ? C.skinFar : C.skin))
  const propAt = (h: Pt): Pt => [h[0] + (f.propAt?.[0] ?? 0), h[1] + (f.propAt?.[1] ?? 0)]

  const fHand = j.fHand ?? j.hand
  leg(fo(j.hip), fo(j.fKnee ?? j.knee), fo(j.fAnkle ?? j.ankle), fo(j.fToe ?? j.toe), true)
  arm(fo(j.sh), fo(j.fElbow ?? j.elbow), fo(fHand), true)
  if (f.farProp !== false) out.push(...prop(f.prop ?? null, fo(propAt(fHand)), true))
  hand(fo(fHand), true)

  const { sh, hip } = j
  let ux = sh[0] - hip[0], uy = sh[1] - hip[1]
  const n = Math.hypot(ux, uy) || 1
  ux /= n; uy /= n
  const [cx, cy] = f.chest ?? f.face
  out.push(...taper(hip, sh, 12.5, 14, C.shirt, C.shirtLine, 2))
  const chest: Pt = [hip[0] + ux * n * 0.72 + cx * 4, hip[1] + uy * n * 0.72 + cy * 4]
  out.push(dot(chest, 12.8, C.shirtLine), dot(chest, 11, C.shirt), ...taper(hip, sh, 10.5, 12, C.shirt), dot(chest, 11, C.shirt))
  out.push(dot(hip, 13.8, C.shortsLine), dot(hip, 12.2, C.shorts))
  out.push(...taper(sh, [sh[0] + ux * 9, sh[1] + uy * 9], 5.5, 5, C.skin, C.skinLine))
  const hc: Pt = [sh[0] + ux * 21, sh[1] + uy * 21]
  const [fx, fy] = f.face
  out.push(dot(hc, 13.6, C.skinLine), dot(hc, 12.2, C.skin))
  out.push(dot([hc[0] - fx * 3.5 + ux * 3.5, hc[1] - fy * 3.5 + uy * 3.5], 11.2, C.hair))
  out.push(dot([hc[0] + fx * 3 - ux * 1.5, hc[1] + fy * 3 - uy * 1.5], 10.2, C.skin))
  out.push(dot([hc[0] + fx * 12.3 - ux * 0.5, hc[1] + fy * 12.3 - uy * 0.5], 2.4, C.skin))
  out.push(dot([hc[0] + fx * 7.5 + ux * 1.5, hc[1] + fy * 7.5 + uy * 1.5], 1.4, C.hair))
  out.push(dot([hc[0] - fx * 0.5 - ux * 0.5, hc[1] - fy * 0.5 - uy * 0.5], 2.2, C.skinFar))

  leg(hip, j.knee, j.ankle, j.toe, false)
  out.push(dot(hip, 12.2, C.shorts))
  arm(sh, j.elbow, j.hand, false)
  out.push(...prop(f.prop ?? null, propAt(j.hand), false))
  hand(j.hand, false)
  out.push(...(f.front ?? []))
  return out
}

export function floor(y: number): ReactNode {
  return <rect key={key()} x={0} y={y} width={480} height={320 - y} fill={C.floor} />
}

export function shadow(cx: number, y: number, w: number): ReactNode {
  return <ellipse key={key()} cx={cx} cy={y} rx={w / 2} ry={4} fill={C.shadow} />
}
