import type { ReactNode } from 'react'
import type { Grip, Muscle, Watch } from '../domain/types'
import { lerp2, type Pt } from './geometry'
import type { Shade } from './anatomy'

export const C = {
  bg: '#34456a', floor: '#4b5f8b', shadow: '#1f2a45',
  skin: '#e8b084', skinFar: '#b07c58', skinLine: '#784a2e', hair: '#2c1e16',
  shirt: '#4084ff', shirtLine: '#183882', shorts: '#58606e', shortsFar: '#3c424e', shortsLine: '#1e222a',
  shoe: '#f0f3f6', shoeFar: '#aab0b8', sole: '#1e2228',
  eq: '#3c4452', eqHi: '#b0bac6', steel: '#8c96a4', accent: '#ff6fb5', plate: '#2a303a',
}

let k = 0
const key = () => `e${k++}`

/** How to dress the figure for one exercise: muscle shading, the grip and the joint to watch. */
export interface Look {
  shade: Partial<Record<Muscle, Shade>>
  /** 0.55 … 1: how bright the working muscle is at this point of the rep. */
  effort: number
  grip: Grip | null
  watch: Watch | null
}

let look: Look | null = null
/** Draw with a look applied (muscles, grip, ring); figures drawn outside this stay plain. */
export function withLook<T>(l: Look | null, draw: () => T): T {
  const prev = look
  look = l
  try { return draw() } finally { look = prev }
}

const SHADE_COLOR: Record<Shade, string> = { work: C.accent, help: C.accent, rest: '#8a929d' }
const shadeOpacity = (s: Shade) => (s === 'work' ? 0.3 + 0.5 * (look?.effort ?? 0.7) : s === 'help' ? 0.32 : 0.42)

/** A muscle belly along a segment, pushed toward one side of it. */
function belly(m: Muscle, a: Pt, b: Pt, side: number, r: number, t0: number, t1: number): ReactNode[] {
  const sh = look?.shade[m]
  if (!sh) return []
  const dx = b[0] - a[0], dy = b[1] - a[1]
  const len = Math.hypot(dx, dy) || 1
  const nx = -dy / len, ny = dx / len
  const tm = (t0 + t1) / 2
  const cx = a[0] + dx * tm + nx * side * r * 0.42, cy = a[1] + dy * tm + ny * side * r * 0.42
  const ang = (Math.atan2(dy, dx) * 180) / Math.PI
  return [<ellipse key={key()} cx={cx} cy={cy} rx={(len * (t1 - t0)) / 2} ry={r * (side ? 0.62 : 0.8)} fill={SHADE_COLOR[sh]} opacity={shadeOpacity(sh)}
    transform={`rotate(${ang} ${cx} ${cy})`} />]
}

function blob(m: Muscle, c: Pt, r: number): ReactNode[] {
  const sh = look?.shade[m]
  return sh ? [<circle key={key()} cx={c[0]} cy={c[1]} r={r} fill={SHADE_COLOR[sh]} opacity={shadeOpacity(sh)} />] : []
}

/** Shading for the front-view figures, which draw their own limbs. */
export const shadeLimb = (m: Muscle, a: Pt, b: Pt, r: number) => belly(m, a, b, 0, r, 0.1, 0.85)
export const shadeBlob = (m: Muscle, c: Pt, r: number) => blob(m, c, r)

/** Which side of segment a→b the point p lies on (+1 / -1), or 0 when it is nearly in line. */
function sideOf(a: Pt, b: Pt, p: Pt, min = 5): number {
  const dx = b[0] - a[0], dy = b[1] - a[1]
  const len = Math.hypot(dx, dy) || 1
  const c = (dx * (p[1] - a[1]) - dy * (p[0] - a[0])) / len
  return Math.abs(c) < min ? 0 : Math.sign(c)
}
/** Which side of a→b a direction points to. */
function sideToward(a: Pt, b: Pt, dir: Pt): number {
  const dx = b[0] - a[0], dy = b[1] - a[1]
  return Math.sign(-dy * dir[0] + dx * dir[1]) || 1
}

/**
 * A closed hand around the handle, drawn for the grip: knuckles and tendons on the back of the hand
 * (palms down), creases and finger pads on the palm (palms up), or the thumb on top (neutral).
 */
function fist(w: Pt, from: Pt, far: boolean, grip: Grip | null): ReactNode[] {
  let dx = w[0] - from[0], dy = w[1] - from[1]
  const len = Math.hypot(dx, dy) || 1
  dx /= len; dy /= len
  let nx = -dy, ny = dx
  if (ny > 0) { nx = -nx; ny = -ny } // n points up the screen, where the thumb sits
  const c: Pt = [w[0] + dx * 3.2, w[1] + dy * 3.2]
  const ang = (Math.atan2(dy, dx) * 180) / Math.PI
  const at = (along: number, across: number): Pt => [c[0] + dx * along + nx * across, c[1] + dy * along + ny * across]
  const out: ReactNode[] = [
    <ellipse key={key()} cx={c[0]} cy={c[1]} rx={7.2} ry={6.4} fill={C.skinLine} transform={`rotate(${ang} ${c[0]} ${c[1]})`} />,
    <ellipse key={key()} cx={c[0]} cy={c[1]} rx={5.9} ry={5.1} fill={far ? C.skinFar : C.skin} transform={`rotate(${ang} ${c[0]} ${c[1]})`} />,
  ]
  if (far || !grip) return out
  const thin = (a: Pt, b: Pt, color: string, wdt = 0.9) => <line key={key()} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={color} strokeWidth={wdt} strokeLinecap="round" />
  if (grip === 'down') {
    // back of the hand: four knuckles across the end of the fist, tendons fanning to them from the wrist
    for (const s of [-3.3, -1.1, 1.1, 3.3]) {
      const kn = at(4.2, s)
      out.push(thin(at(-3.4, s * 0.45), at(3, s * 0.92), C.skinLine, 0.8))
      out.push(<circle key={key()} cx={kn[0]} cy={kn[1]} r={1.35} fill="#f3c7a0" stroke={C.skinLine} strokeWidth={0.7} />)
    }
  } else if (grip === 'up') {
    // palm: crease lines across it and the finger pads curling over the handle
    out.push(<path key={key()} d={`M ${at(-2.2, -3.6).join(' ')} Q ${at(-0.6, 0).join(' ')} ${at(-2.2, 3.6).join(' ')}`} fill="none" stroke={C.skinLine} strokeWidth={0.9} />)
    out.push(<path key={key()} d={`M ${at(0.4, -3.4).join(' ')} Q ${at(1.8, 0).join(' ')} ${at(0.4, 3.4).join(' ')}`} fill="none" stroke={C.skinLine} strokeWidth={0.8} />)
    for (const s of [-3, -1, 1, 3]) out.push(<circle key={key()} cx={at(4.4, s)[0]} cy={at(4.4, s)[1]} r={1.2} fill="#f7d2ae" stroke={C.skinLine} strokeWidth={0.6} />)
  } else {
    // neutral: thumb wrapped over the top with its knuckle, the first finger knuckle beside it
    out.push(...taper(at(-2.5, 5), at(3.2, 5.6), 2.4, 2, C.skin, C.skinLine, 0.9))
    out.push(<circle key={key()} cx={at(0.2, 5.4)[0]} cy={at(0.2, 5.4)[1]} r={1} fill={C.skinLine} />)
    out.push(<circle key={key()} cx={at(4.4, 2.6)[0]} cy={at(4.4, 2.6)[1]} r={1.3} fill="#f3c7a0" stroke={C.skinLine} strokeWidth={0.7} />)
    out.push(thin(at(4.6, 0.4), at(4.6, -3.8), C.skinLine, 0.8))
  }
  return out
}

/** Blue ring on the joint to watch. */
export function ring(p: Pt): ReactNode[] {
  return [
    <circle key={key()} cx={p[0]} cy={p[1]} r={13} fill="none" stroke={C.shadow} strokeWidth={4} opacity={0.5} />,
    <circle key={key()} cx={p[0]} cy={p[1]} r={13} fill="none" stroke="#ffc933" strokeWidth={2.2} />,
  ]
}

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
    if (far || !look) return
    // knees bend backward: the hamstrings sit on the side the shin folds toward, the quads opposite
    const ham = sideOf(h, kn, a, 6) || -sideToward(h, kn, f.face)
    out.push(...belly('quads', h, kn, -ham, 10, 0.3, 0.92), ...belly('hamstrings', h, kn, ham, 10, 0.3, 0.92))
    out.push(...belly('calves', kn, a, -(sideOf(kn, a, t, 2) || 1), 7, 0.12, 0.62))
  }
  const arm = (s: Pt, e: Pt, w: Pt, far: boolean) => {
    const sk = far ? C.skinFar : C.skin
    out.push(...taper(s, e, 7.5, 5.8, sk, C.skinLine), ...taper(e, w, 5.8, 4.3, sk, C.skinLine))
    if (far || !look) return
    // the biceps sit on the side the forearm folds toward; a straight arm uses the front of the body
    const bi = sideOf(s, e, w, 6) || sideToward(s, e, f.face)
    out.push(...belly('biceps', s, e, bi, 7.5, 0.22, 0.9), ...belly('triceps', s, e, -bi, 7.5, 0.18, 0.9))
    out.push(...belly('forearms', e, w, 0, 5.6, 0.08, 0.7), ...blob('shoulders', s, 7.6))
  }
  const hand = (w: Pt, from: Pt, far: boolean) => out.push(...fist(w, from, far, look?.grip ?? null))
  const propAt = (h: Pt): Pt => [h[0] + (f.propAt?.[0] ?? 0), h[1] + (f.propAt?.[1] ?? 0)]

  const fHand = j.fHand ?? j.hand
  leg(fo(j.hip), fo(j.fKnee ?? j.knee), fo(j.fAnkle ?? j.ankle), fo(j.fToe ?? j.toe), true)
  arm(fo(j.sh), fo(j.fElbow ?? j.elbow), fo(fHand), true)
  if (f.farProp !== false) out.push(...prop(f.prop ?? null, fo(propAt(fHand)), true))
  hand(fo(fHand), fo(j.fElbow ?? j.elbow), true)

  const { sh, hip } = j
  let ux = sh[0] - hip[0], uy = sh[1] - hip[1]
  const n = Math.hypot(ux, uy) || 1
  ux /= n; uy /= n
  const [cx, cy] = f.chest ?? f.face
  out.push(...taper(hip, sh, 12.5, 14, C.shirt, C.shirtLine, 2))
  const chest: Pt = [hip[0] + ux * n * 0.72 + cx * 4, hip[1] + uy * n * 0.72 + cy * 4]
  out.push(dot(chest, 12.8, C.shirtLine), dot(chest, 11, C.shirt), ...taper(hip, sh, 10.5, 12, C.shirt), dot(chest, 11, C.shirt))
  if (look) {
    const front = sideToward(hip, sh, [cx, cy])
    out.push(...belly('chest', hip, sh, front, 12, 0.55, 0.95), ...belly('abs', hip, sh, front, 11, 0.12, 0.5), ...belly('back', hip, sh, -front, 12, 0.42, 0.96))
  }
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
  if (look) out.push(...blob('glutes', [hip[0] - cx * 5, hip[1] - cy * 5], 9.5))
  arm(sh, j.elbow, j.hand, false)
  out.push(...prop(f.prop ?? null, propAt(j.hand), false))
  hand(j.hand, j.elbow, false)
  out.push(...(f.front ?? []))
  const watch = look?.watch?.joint
  if (watch) out.push(...ring(j[watch]))
  return out
}

export function floor(y: number): ReactNode {
  return <rect key={key()} x={0} y={y} width={480} height={320 - y} fill={C.floor} />
}

export function shadow(cx: number, y: number, w: number): ReactNode {
  return <ellipse key={key()} cx={cx} cy={y} rx={w / 2} ry={4} fill={C.shadow} />
}

/** Front view of the hand for the grip, in a small box in the corner of a large demo. */
export function gripInset(grip: Grip, label: string): ReactNode[] {
  const x = 10, y = 250, cx = 34, cy = 281
  const out: ReactNode[] = [
    <rect key={key()} x={x} y={y} width={140} height={60} rx={10} fill={C.shadow} opacity={0.85} stroke={C.floor} />,
    <text key={key()} x={64} y={272} fontSize={11} fill="#c3cde0" fontFamily="Figtree, system-ui, sans-serif">Grip</text>,
    <text key={key()} x={64} y={290} fontSize={14} fontWeight={600} fill="#f2f4f7" fontFamily="Figtree, system-ui, sans-serif">{label}</text>,
  ]
  const skin = (el: ReactNode) => out.push(el)
  if (grip === 'neutral') {
    // side of the fist: thumb on top with its knuckle, first finger knuckle beside it
    skin(<rect key={key()} x={cx - 13} y={cy - 9} width={26} height={22} rx={9} fill={C.skin} stroke={C.skinLine} strokeWidth={1.4} />)
    skin(<rect key={key()} x={cx - 12} y={cy - 15} width={20} height={8} rx={4} fill={C.skin} stroke={C.skinLine} strokeWidth={1.2} />)
    skin(<circle key={key()} cx={cx - 2} cy={cy - 11} r={1.4} fill={C.skinLine} />)
    for (const dy of [-3, 3, 9]) skin(<line key={key()} x1={cx + 3} y1={cy + dy} x2={cx + 12} y2={cy + dy} stroke={C.skinLine} strokeWidth={1} strokeLinecap="round" />)
    skin(<circle key={key()} cx={cx + 9} cy={cy - 6} r={2} fill="#f3c7a0" stroke={C.skinLine} strokeWidth={0.8} />)
    return out
  }
  // hand seen flat: four fingers curled over a handle, thumb at the side
  skin(<rect key={key()} x={cx - 12} y={cy - 6} width={24} height={20} rx={7} fill={C.skin} stroke={C.skinLine} strokeWidth={1.4} />)
  skin(<rect key={key()} x={cx - 17} y={cy - 2} width={7} height={13} rx={3.5} fill={C.skin} stroke={C.skinLine} strokeWidth={1.2} />)
  for (const i of [0, 1, 2, 3]) {
    const fx = cx - 9 + i * 6
    skin(<rect key={key()} x={fx - 2.8} y={cy - 16} width={5.6} height={12} rx={2.8} fill={C.skin} stroke={C.skinLine} strokeWidth={1} />)
    if (grip === 'down') {
      skin(<circle key={key()} cx={fx} cy={cy - 6} r={1.8} fill="#f3c7a0" stroke={C.skinLine} strokeWidth={0.8} />)
      skin(<line key={key()} x1={fx} y1={cy - 3} x2={cx - 2 + i * 1.3} y2={cy + 11} stroke={C.skinLine} strokeWidth={0.8} opacity={0.7} />)
    } else {
      skin(<circle key={key()} cx={fx} cy={cy - 13.5} r={2} fill="#f7d2ae" />)
      skin(<line key={key()} x1={fx - 2} y1={cy - 9} x2={fx + 2} y2={cy - 9} stroke={C.skinLine} strokeWidth={0.8} />)
    }
  }
  if (grip === 'up') {
    skin(<path key={key()} d={`M ${cx - 9} ${cy + 1} Q ${cx} ${cy + 4} ${cx + 10} ${cy}`} fill="none" stroke={C.skinLine} strokeWidth={1} />)
    skin(<path key={key()} d={`M ${cx - 9} ${cy + 6} Q ${cx - 1} ${cy + 9} ${cx + 9} ${cy + 5}`} fill="none" stroke={C.skinLine} strokeWidth={1} />)
    skin(<path key={key()} d={`M ${cx - 7} ${cy + 13} Q ${cx - 6} ${cy + 6} ${cx - 2} ${cy + 3}`} fill="none" stroke={C.skinLine} strokeWidth={0.9} />)
  }
  return out
}
