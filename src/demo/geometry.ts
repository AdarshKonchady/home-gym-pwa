export type Pt = [number, number]

export const TORSO = 70, UARM = 40, FARM = 38, THIGH = 48, SHIN = 46

/** Point at angle `a` (deg, CCW from +x with y up) and distance `L` from `p`, in screen coords. */
export function P(p: Pt, a: number, L: number): Pt {
  const r = (a * Math.PI) / 180
  return [p[0] + L * Math.cos(r), p[1] - L * Math.sin(r)]
}

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const lerp2 = (a: Pt, b: Pt, t: number): Pt => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]
export const ease = (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, t)))
export const add = (a: Pt, d: Pt): Pt => [a[0] + d[0], a[1] + d[1]]

/** Two-bone IK. `prefer` picks between the two elbow/knee solutions. */
export function ik(s: Pt, h: Pt, l1: number, l2: number, prefer: (a: Pt, b: Pt) => Pt): Pt {
  const dx = h[0] - s[0], dy = h[1] - s[1]
  let d = Math.hypot(dx, dy)
  d = Math.min(Math.max(d, Math.abs(l1 - l2) + 1e-3), l1 + l2 - 1e-3)
  const a = Math.atan2(dy, dx)
  const c = Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)))
  const b = Math.acos(c)
  const e1: Pt = [s[0] + l1 * Math.cos(a + b), s[1] + l1 * Math.sin(a + b)]
  const e2: Pt = [s[0] + l1 * Math.cos(a - b), s[1] + l1 * Math.sin(a - b)]
  return prefer(e1, e2)
}

export const forward = (a: Pt, b: Pt) => (a[0] > b[0] ? a : b)
export const backward = (a: Pt, b: Pt) => (a[0] < b[0] ? a : b)
export const lower = (a: Pt, b: Pt) => (a[1] > b[1] ? a : b)
export const upper = (a: Pt, b: Pt) => (a[1] < b[1] ? a : b)

/** Piecewise eased value over a loop: segments of [fraction, from, to]. */
export function phase(u: number, segs: [number, number, number][]): number {
  let acc = 0
  for (const [dur, a, b] of segs) {
    if (u < acc + dur) return lerp(a, b, ease((u - acc) / dur))
    acc += dur
  }
  return segs[segs.length - 1][2]
}

/**
 * 0 = start position, 1 = stretched/bottom. Over the ~5 s loop that is the app's 3-1-1 tempo: a 3 s
 * lowering, a short pause in the stretch, a 1 s lift and a breath at the top. Eased in and out.
 */
export const lowerFirst = (u: number) => phase(u, [[0.06, 0, 0], [0.56, 0, 1], [0.12, 1, 1], [0.2, 1, 0], [0.06, 0, 0]])
/** 0 = start, 1 = contracted. 1 s lift, squeeze, 3 s lowering. */
export const liftFirst = (u: number) => phase(u, [[0.06, 0, 0], [0.2, 0, 1], [0.12, 1, 1], [0.56, 1, 0], [0.06, 0, 0]])

/** How hard the working muscle is pushing through the loop (0.55 easing off … 1 at the lift). */
export function effort(u: number, tempo: 'lower' | 'lift' | 'hold'): number {
  if (tempo === 'hold') return 0.85
  return tempo === 'lift'
    ? phase(u, [[0.06, 0.6, 0.75], [0.2, 0.75, 1], [0.12, 1, 1], [0.56, 1, 0.55], [0.06, 0.55, 0.6]])
    : phase(u, [[0.06, 0.6, 0.55], [0.56, 0.55, 0.7], [0.12, 0.7, 0.75], [0.2, 0.75, 1], [0.06, 1, 0.6]])
}
