// Poses for every exercise animation. Each pose(u) maps a point in the rep (0…1, one loop) to world targets
// for the rig in core.js. World: y up, floor at 0, about 10 cm a unit; the figure's left is +x and it faces +z
// unless a pose turns it. Rep timing matches the app's 2D demos (3 s lowering, pause, 1 s lift).
import * as THREE from './three.module.min.js'

// ---- timing (same beats as src/demo/geometry.ts)
const lerp = (a, b, t) => a + (b - a) * t
const ease = (t) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, t)))
function phase(u, segs) {
  let acc = 0
  for (const [dur, a, b] of segs) {
    if (u < acc + dur) return lerp(a, b, ease((u - acc) / dur))
    acc += dur
  }
  return segs[segs.length - 1][2]
}
const lowerFirst = (u) => phase(u, [[0.06, 0, 0], [0.56, 0, 1], [0.12, 1, 1], [0.2, 1, 0], [0.06, 0, 0]])
const liftFirst = (u) => phase(u, [[0.06, 0, 0], [0.2, 0, 1], [0.12, 1, 1], [0.56, 1, 0], [0.06, 0, 0]])

// ---- small vector helpers
const v = (x, y, z) => new THREE.Vector3(x, y, z)
const lv = (a, b, t) => a.clone().lerp(b, t)
const deg = (d) => (d * Math.PI) / 180
/** Unit vector in the y–z plane at angle a (degrees) from +z toward +y. */
const yz = (a, x = 0) => v(x, Math.sin(deg(a)), Math.cos(deg(a))).normalize()
/** A body frame from where the spine points (up) and the chest faces (front); w() maps local (left, up, front) to world. */
function Fr(up, front) {
  const u = up.clone().normalize(), f = front.clone().sub(u.clone().multiplyScalar(front.dot(u))).normalize()
  const s = new THREE.Vector3().crossVectors(u, f)
  return { up: u, front: f, left: s, w: (x, y, z) => s.clone().multiplyScalar(x).add(u.clone().multiplyScalar(y)).add(f.clone().multiplyScalar(z)) }
}
const STAND = Fr(v(0, 1, 0), v(0, 0, 1))
// rest offsets from the pelvis root (body.json): shoulder and hip joints, left side
const SH = [2.07, 4.55, 0.79], HP = [1.08, 0.03, 0.53]
const X = { L: 1, R: -1 }
const shoulder = (root, F, s) => root.clone().add(F.w(X[s] * SH[0], SH[1], SH[2]))
const hipJ = (root, F, s) => root.clone().add(F.w(X[s] * HP[0], HP[1], HP[2]))
/** Root that puts the mid-shoulder point at m for torso frame F. */
const rootAtShoulders = (m, F) => m.clone().sub(F.w(0, SH[1], SH[2]))
const ARM = 5.9, LEG = 8.65, ANK = 0.75 // arm and leg reach, ankle height with the foot flat
const flatFoot = (s, front = v(0, 0, 1)) => ({ front: front.clone().add(v(X[s] * 0.12, 0, 0)), up: v(0, 1, 0) })
const PALM_IN = { L: v(-1, 0, 0), R: v(1, 0, 0) }
// Face-down poses face -z, so the figure's left is -x there.
const MX = { L: -1, R: 1 }, PALM_IN_DOWN = { L: v(1, 0, 0), R: v(-1, 0, 0) }
const both = (fn) => ({ L: fn('L'), R: fn('R') })

/** Standing legs: ankles under the hips, a stance width and an optional step offset per side. */
function standLegs(root, F, { width = 1.15, z = 0.2, toe = 0.12, pole } = {}) {
  return both((s) => ({ ankle: v(X[s] * width, ANK, root.z + z), pole: pole ?? v(X[s] * toe, 0, 1), foot: flatFoot(s, v(X[s] * toe, 0, 1)) }))
}
/** Arms hanging straight down with a soft bend, holding whatever the hands hold. */
function hangArms(root, F, { fwd = 0.3, out = 0.25, drop = 5.65, palm = PALM_IN } = {}) {
  return both((s) => ({ hand: shoulder(root, F, s).add(v(X[s] * out, -drop, fwd)), pole: v(X[s] * 0.2, 0, -1), palm: palm[s] }))
}
/** Grip faces for a hand pointing along `along` in a frame: 'up' (palm toward the face side), 'down', 'neutral' (thumbs up). */
function palmFor(grip, s, toward, neutral) {
  if (grip === 'neutral') return neutral ?? PALM_IN[s]
  return grip === 'up' ? toward.clone() : toward.clone().negate()
}

// ---- lying and pressing
const BENCH = { type: 'bench', top: 4.3, z: 0 }
const supine = Fr(v(0, 0, -1), v(0, 1, 0)) // head toward -z, chest up
const proneF = Fr(v(0, 0, -1), v(0, -1, 0)) // head toward -z, chest down

function benchLegs(root) {
  return both((s) => ({ ankle: v(X[s] * 2.3, ANK, root.z + 4.6), pole: v(X[s] * 0.3, 1, 0.4), foot: flatFoot(s) }))
}
/** Dumbbell press in a torso frame: t 0 = arms up, 1 = hands beside the chest. */
function press(root, F, t, grip) {
  return both((s) => {
    const sh = shoulder(root, F, s)
    const top = sh.clone().add(F.w(X[s] * -0.35, 0.4, 5.55)), bot = sh.clone().add(F.w(X[s] * 0.95, -0.6, 1.35))
    return { hand: lv(top, bot, t), pole: F.w(X[s] * 1, -0.9, -1.2), palm: grip === 'neutral' ? F.w(-X[s], 0, 0) : F.up.clone().negate() }
  })
}

export const POSES = {
  'bench-flat': {
    kit: [BENCH], prop: 'db', view: { az: 62, el: 22 },
    pose(u, h) {
      const t = lowerFirst(u), root = v(0, 4.3 + 0.38, 1.6)
      return { root, hips: supine, torso: supine, arms: press(root, supine, t, h.grip), legs: benchLegs(root) }
    },
  },
  'bench-incline': {
    kit: [{ type: 'incline', z0: 0, angle: 40, top: 4.4 }], prop: 'db', view: { az: 62, el: 18 },
    pose(u, h) {
      const t = lowerFirst(u), a = deg(40)
      const F = Fr(v(0, Math.sin(a), -Math.cos(a)), v(0, Math.cos(a), Math.sin(a)))
      const root = v(0, 4.4, 0).add(F.up.clone().multiplyScalar(0.9)).add(F.front.clone().multiplyScalar(0.42)).add(v(0, 0.55, 0.5))
      const hips = Fr(v(0, 0.85, -0.5), v(0, 0.5, 0.85))
      return { root, hips, torso: F, arms: press(root, F, t, h.grip),
        legs: both((s) => ({ ankle: v(X[s] * 2.2, ANK, 4.8), pole: v(X[s] * 0.2, 1, 0.6), foot: flatFoot(s) })) }
    },
  },
  pushup: {
    kit: [{ type: 'pushupHandles', w: 2.6, z: -1 }], prop: null, view: { az: 72, el: 14 },
    pose(u, h) {
      const t = lowerFirst(u), close = h.variant === 'close'
      const D = 13.0 // ankles to mid-shoulders with the body straight
      const shY = lerp(7.1, 3.1, t), ankle = v(0, 0.95, 11.0)
      const th = Math.asin((shY - ankle.y) / D)
      const up = v(0, Math.sin(th), -Math.cos(th)), F = Fr(up, v(0, -Math.cos(th), -Math.sin(th)))
      const shM = ankle.clone().add(up.clone().multiplyScalar(D))
      const root = rootAtShoulders(shM, F)
      const hx = close ? 1.25 : 2.6
      return { root, hips: F, torso: F,
        arms: both((s) => ({ hand: v(MX[s] * hx, 1.45, -1), pole: close ? v(MX[s] * 0.15, 0.6, 1) : v(MX[s] * 0.7, 0.5, 1), palm: v(0, -1, 0) })),
        legs: both((s) => ({ ankle: v(MX[s] * 0.9, ankle.y, ankle.z), pole: F.front, foot: { front: v(0, -1, 0.35), up: v(0, -0.35, -1) } })) }
    },
  },
  pullup: { kit: [{ type: 'tower' }], prop: null, view: { az: 38, el: 6 }, pose: (u) => hang(liftFirst(u), false) },
  chinup: { kit: [{ type: 'tower' }], prop: null, view: { az: 38, el: 6 }, pose: (u) => hang(liftFirst(u), true) },
  'ohp-seated': {
    kit: [{ type: 'incline', z0: -0.6, angle: 85, top: 4.4 }], prop: 'db', view: { az: 40, el: 10 },
    pose(u) {
      const t = 1 - lowerFirst(u), root = v(0, 5.35, 0.1)
      return { root, ...seatedLegs(root),
        arms: both((s) => {
          const sh = shoulder(root, STAND, s)
          return { hand: lv(sh.clone().add(v(X[s] * 1.0, 0.55, 0.7)), sh.clone().add(v(X[s] * 0.35, 5.5, 0.35)), t), pole: v(X[s] * 1, -0.25, 0.2), palm: v(0, 0, 1) }
        }) }
    },
  },
  'row-one-arm': {
    kit: (h) => (h.variant === 'barbell' ? [] : [{ type: 'bench', top: 4.3, x: 2.3, z: 0 }]), prop: 'db', one: 'R', view: { az: -70, el: 16 },
    pose(u, h) { return braced(u, h, 'row') },
  },
  kickback: {
    kit: [{ type: 'bench', top: 4.3, x: 2.3, z: 0 }], prop: 'db', one: 'R', view: { az: -84, el: 12 },
    pose(u, h) { return braced(u, h, 'kick') },
  },
  'row-chest-supported': {
    kit: [{ type: 'incline', z0: 0, angle: 38, top: 4.4, back: 8 }], prop: 'db', view: { az: 75, el: 12 },
    pose(u, h) {
      const t = liftFirst(u), a = deg(38)
      // chest on a pad rising toward -z; facing the pad
      const up = v(0, Math.sin(a), -Math.cos(a)), F = Fr(up, v(0, -Math.cos(a), -Math.sin(a)))
      const root = v(0, 4.4, 0).add(up.clone().multiplyScalar(1.6)).add(v(0, Math.cos(a), Math.sin(a)).multiplyScalar(2.1))
      const fly = h.variant === 'fly'
      return { root, hips: Fr(v(0, 0.75, -0.66), v(0, -0.66, -0.75)), torso: F,
        legs: both((s) => ({ ankle: v(MX[s] * 1.5, ANK, 5.6), pole: v(MX[s] * 0.1, 0.2, -1), foot: flatFoot(s, v(0, 0, -1)) })),
        arms: both((s) => {
          const sh = shoulder(root, F, s)
          const low = sh.clone().add(v(MX[s] * 0.2, -5.5, -0.3))
          if (fly) return { hand: lv(low, sh.clone().add(v(MX[s] * 5.0, -1.7, 0.4)), t), pole: v(0, 1, 0.3), palm: PALM_IN_DOWN[s] }
          return { hand: lv(low, sh.clone().add(v(MX[s] * 0.7, -1.9, 2.6)), t), pole: v(MX[s] * 0.25, lerp(-0.2, 1, t), 1), palm: PALM_IN_DOWN[s] }
        }) }
    },
  },
  'curl-ez': {
    kit: [], prop: 'ez', view: { az: 55, el: 8 },
    pose(u, h) {
      const t = liftFirst(u), root = v(0, 9.2, 0)
      const a = lerp(-72, 62, t)
      const db = h.prop !== 'ez'
      return { root, legs: standLegs(root, STAND),
        arms: both((s) => {
          const el = shoulder(root, STAND, s).add(v(X[s] * (db ? 0.3 : 0.1), -2.38, lerp(0.45, 0.9, t)))
          const fa = yz(a), toward = v(0, Math.cos(deg(a)), -Math.sin(deg(a)))
          const hand = el.clone().add(fa.clone().multiplyScalar(3.43)).add(v(X[s] * (db ? 0.1 : -0.55), 0, 0))
          return { hand, pole: v(X[s] * 0.15, -1, -0.3), palm: palmFor(h.grip ?? 'up', s, toward.negate()) }
        }) }
    },
  },
  'curl-incline': {
    kit: [{ type: 'incline', z0: -0.6, angle: 62, top: 4.4 }], prop: 'db', view: { az: 75, el: 8 },
    pose(u, h) {
      const t = liftFirst(u), a = deg(62)
      const F = Fr(v(0, Math.sin(a), -Math.cos(a)), v(0, Math.cos(a), Math.sin(a)))
      const root = v(0, 5.4, -0.2)
      const b = lerp(-92, 70, t)
      return { root, hips: Fr(v(0, 0.95, -0.3), v(0, 0.3, 0.95)), torso: F, legs: seatedLegs(root).legs,
        arms: both((s) => {
          const el = shoulder(root, F, s).add(v(X[s] * 0.25, -2.45, -0.15))
          const fa = yz(b), toward = v(0, Math.cos(deg(b)), -Math.sin(deg(b)))
          return { hand: el.clone().add(fa.multiplyScalar(3.43)), pole: v(X[s] * 0.15, -1, -0.6), palm: palmFor(h.grip ?? 'up', s, toward.negate()) }
        }) }
    },
  },
  dip: {
    kit: [{ type: 'tower' }], prop: null, view: { az: 70, el: 8 }, fit: 'figure',
    pose(u) {
      const t = lowerFirst(u)
      const F = Fr(v(0, 1, lerp(0.05, 0.45, t)), v(0, lerp(-0.05, -0.45, t), 1))
      const shM = v(0, lerp(18.1, 15.6, t), lerp(-0.6, 0.15, t))
      const root = rootAtShoulders(shM, F)
      return { root, hips: F, torso: F,
        arms: both((s) => ({ hand: v(X[s] * 2.6, 12.55, -0.6), pole: v(X[s] * 0.15, 0, -1), palm: PALM_IN[s] })),
        legs: both((s) => ({ ankle: hipJ(root, F, s).add(v(X[s] * -0.5, -6.4, -3.6)), pole: v(0, 0, 1), foot: { front: v(0, -0.7, 0.6), up: v(0, 0.6, 0.7) } })) }
    },
  },
  'skull-crusher': {
    kit: [BENCH], prop: 'ez', view: { az: 72, el: 20 },
    pose(u, h) {
      const t = lowerFirst(u), root = v(0, 4.3 + 0.38, 1.6)
      const a = lerp(98, 200, t) // forearm angle from the feet direction toward the head
      return { root, hips: supine, torso: supine, legs: benchLegs(root),
        arms: both((s) => {
          const el = shoulder(root, supine, s).add(v(X[s] * -0.55, 2.42, -0.4))
          const fa = v(0, Math.sin(deg(a)), Math.cos(deg(a))), toward = v(0, Math.cos(deg(a)), -Math.sin(deg(a)))
          const hand = el.clone().add(fa.multiplyScalar(3.43)).add(v(X[s] * -0.25, 0, 0))
          return { hand, pole: v(0, 0.2, 1), palm: palmFor(h.grip ?? 'down', s, toward) }
        }) }
    },
  },
  'lateral-raise': {
    kit: [], prop: 'db', view: { az: 14, el: 6 },
    pose(u) {
      const t = liftFirst(u), root = v(0, 9.2, 0)
      const up = lerp(-78, 0, t), bend = deg(24)
      return { root, legs: standLegs(root, STAND),
        arms: both((s) => {
          const sh = shoulder(root, STAND, s)
          const ua = v(X[s] * Math.cos(deg(up)), Math.sin(deg(up)), 0.18).normalize()
          const fwd = v(0, -0.25, 1).normalize()
          const fa = ua.clone().multiplyScalar(Math.cos(bend)).add(fwd.multiplyScalar(Math.sin(bend))).normalize()
          const el = sh.clone().add(ua.clone().multiplyScalar(2.48))
          return { hand: el.add(fa.multiplyScalar(3.43)), pole: v(0, lerp(0.2, 1, t), -1), palm: lv(PALM_IN[s], v(0, -1, 0), t).normalize() }
        }) }
    },
  },
  'goblet-squat': {
    kit: [], prop: 'db', goblet: true, view: { az: 48, el: 8 },
    pose(u, h) {
      const k = lowerFirst(u)
      if (h.variant === 'back') return backSquat(k, h)
      const root = lv(v(0, 9.15, 0), v(0, 5.6, -2.3), k)
      const F = Fr(v(0, 1, lerp(0.02, 0.62, k)), v(0, lerp(-0.02, -0.62, k), 1))
      const hips = Fr(v(0, 1, lerp(0, 1.0, k)), v(0, lerp(0, -1, k), 1))
      const chest = root.clone().add(F.w(0, 3.6, 1.6))
      return { root, hips, torso: F, legs: squatLegs(root),
        blockAxis: F.up, blockAt: F.w(0, -0.5, 0.25),
        arms: both((s) => ({ hand: chest.clone().add(F.w(X[s] * 0.95, -0.2, 1.6)), pole: F.w(X[s] * 0.35, -1, 0), palm: F.w(-X[s], 0, 0) })) }
    },
  },
  'split-squat': {
    kit: [{ type: 'bench', top: 4.3, z: -7.4, across: true, length: 9 }], prop: 'db', view: { az: 72, el: 10 },
    pose(u) {
      const t = lowerFirst(u)
      const root = lv(v(0, 9.05, -0.9), v(0, 5.9, -1.3), t)
      const F = Fr(v(0, 1, 0.16), v(0, -0.16, 1))
      return { root, hips: F, torso: F, arms: hangArms(root, F, { fwd: 0.25 }),
        legs: { L: { ankle: v(1.2, ANK, 2.4), pole: v(0.1, 0, 1), foot: flatFoot('L') },
          R: { ankle: v(-1.2, 4.3 + 0.55, -6.6), pole: v(0, -1, 0.35), foot: { front: v(0, -0.45, -1), up: v(0, -1, 0.45) } } } }
    },
  },
  'split-stance': {
    kit: [], prop: 'db', view: { az: 76, el: 10 },
    pose(u) {
      const t = lowerFirst(u)
      const root = v(0, lerp(8.55, 5.7, t), -1.4)
      const F = Fr(v(0, 1, 0.08), v(0, -0.08, 1))
      return { root, hips: F, torso: F, arms: hangArms(root, F),
        legs: { L: { ankle: v(1.15, ANK, 1.4), pole: v(0.1, 0, 1), foot: flatFoot('L') },
          R: { ankle: v(-1.15, 1.25, -5.4), pole: v(0, -1, 0.5), foot: { front: v(0, -0.65, 0.75), up: v(0, 0.75, 0.65) } } } }
    },
  },
  rdl: {
    kit: (h) => (h.variant === 'thrust' ? [{ type: 'bench', top: 4.3, z: -4.6, across: true, length: 9 }] : []), prop: 'db', view: { az: 76, el: 10 },
    pose(u, h) {
      const t = lowerFirst(u)
      if (h.variant === 'thrust') return hipThrust(t)
      const a = lerp(88, 22, t)
      const F = Fr(yz(a), yz(a - 90))
      const root = lv(v(0, 9.2, 0), v(0, 8.95, -2.1), t)
      return { root, hips: F, torso: F, legs: standLegs(root, STAND, { z: lerp(0.2, 2.3, t) }),
        arms: both((s) => ({ hand: shoulder(root, F, s).add(v(X[s] * -0.35, -5.6, lerp(0.45, 0.1, t))), pole: v(X[s] * 0.3, 0, -1), palm: v(0, 0, -1) })) }
    },
  },
  'rdl-single': {
    kit: [], prop: 'db', view: { az: 76, el: 10 },
    pose(u) {
      const t = lowerFirst(u), a = lerp(88, 12, t)
      const F = Fr(yz(a), yz(a - 90))
      const root = lv(v(0, 9.2, 0), v(0, 9.0, -1.4), t)
      const back = F.up.clone().negate()
      const hR = hipJ(root, F, 'R')
      return { root, hips: F, torso: F,
        arms: both((s) => ({ hand: shoulder(root, F, s).add(v(X[s] * -0.35, -5.6, lerp(0.45, 0.1, t))), pole: v(X[s] * 0.3, 0, -1), palm: v(0, 0, -1) })),
        legs: { L: { ankle: v(1.05, ANK, root.z + lerp(0.2, 1.55, t)), pole: v(0.1, 0, 1), foot: flatFoot('L') },
          R: { ankle: lv(v(-1.05, ANK + 0.25, root.z - 0.4), hR.clone().add(back.multiplyScalar(8.5)), t), pole: lv(v(0, 0, 1), v(0, -1, 0), t), foot: { front: lv(v(0, -0.3, 1), v(0, -1, -0.2), t), up: lv(v(0, 1, 0.3), v(0, -0.2, 1), t) } } } }
    },
  },
  'step-up': {
    kit: [{ type: 'bench', top: 4.3, z: 3.6, across: true, length: 9 }], prop: 'db', view: { az: 78, el: 10 },
    pose(u) {
      const t = liftFirst(u)
      const root = lv(v(0, 8.7, 0.3), v(0, 13.45, 3.3), t)
      const F = Fr(v(0, 1, lerp(0.3, 0.05, t)), v(0, lerp(-0.3, -0.05, t), 1))
      const r = ease(t) // the back foot leaves the floor as the body rises
      return { root, hips: F, torso: F, arms: hangArms(root, F),
        legs: { L: { ankle: v(1.15, 4.3 + ANK, 3.6), pole: v(0.1, 0, 1), foot: flatFoot('L') },
          R: { ankle: lv(v(-1.15, ANK, -1.6), v(-1.15, 4.3 + ANK, 3.3), r).add(v(0, Math.sin(Math.PI * r) * 1.6, 0)), pole: v(-0.1, 0, 1),
            foot: { front: lv(v(-0.1, -0.15, 1), v(-0.1, 0, 1), r), up: v(0, 1, 0.15) } } } }
    },
  },
  'reverse-lunge': {
    kit: [], prop: 'db', view: { az: 76, el: 10 },
    pose(u) {
      const step = phase(u, [[0.06, 0, 0], [0.14, 0, 1], [0.62, 1, 1], [0.12, 1, 0], [0.06, 0, 0]])
      const drop = phase(u, [[0.14, 0, 0], [0.48, 0, 1], [0.12, 1, 1], [0.2, 1, 0], [0.06, 0, 0]])
      const root = v(0, lerp(9.15, 5.7, drop) - 0.25 * Math.sin(Math.PI * step) * (1 - drop), lerp(0.4, -1.4, step))
      const F = Fr(v(0, 1, 0.08), v(0, -0.08, 1))
      return { root, hips: F, torso: F, arms: hangArms(root, F),
        legs: { L: { ankle: v(1.15, ANK, 1.4), pole: v(0.1, 0, 1), foot: flatFoot('L') },
          R: { ankle: lv(v(-1.15, ANK, 0.4), v(-1.15, 1.25, -5.4), step).add(v(0, Math.sin(Math.PI * step) * 0.8 * (1 - drop), 0)), pole: lv(v(0, 0, 1), v(0, -1, 0.5), step),
            foot: { front: lv(v(-0.1, 0, 1), v(0, -0.65, 0.75), step), up: lv(v(0, 1, 0), v(0, 0.75, 0.65), step) } } } }
    },
  },
  'leg-curl': {
    kit: [BENCH], prop: null, load: 'leg', view: { az: -78, el: 16 },
    legArm: (u) => ({ pivot: [0, 4.9, 7.0], ang: deg(lerp(5, 103, liftFirst(u))) }), // pad rides on the backs of the ankles
    pose(u) {
      const t = liftFirst(u), root = v(0, 4.3 + 1.75, 2.85)
      const a = lerp(-6, 92, t) // shin angle above level, from the knee toward +z
      const hips = Fr(v(0, 0.1, -1), v(0, -1, -0.1))
      return { root, hips, torso: proneF, head: Fr(v(0, 0.35, -1), v(0, -1, -0.35)),
        arms: both((s) => ({ hand: v(MX[s] * 1.7, 3.9, -4.6), pole: v(MX[s] * 1, 0.5, 0.3), palm: PALM_IN_DOWN[s] })),
        legs: both((s) => {
          const kn = v(MX[s] * 0.9, 5.15, 7.0)
          return { ankle: kn.clone().add(yz(a).multiplyScalar(4.35)), pole: v(0, -1, 0), foot: { front: yz(a - 70), up: yz(a + 20) } }
        }) }
    },
  },
  'leg-extension': {
    kit: [{ type: 'bench', top: 4.3, z: -1 }], prop: null, load: 'leg', view: { az: 72, el: 10 },
    legArm: (u) => ({ pivot: [0, 4.45, 5.6], ang: deg(lerp(-90, -6, liftFirst(u))) }),
    pose(u) {
      const t = liftFirst(u), root = v(0, 5.3, 0.6)
      const a = lerp(-88, -4, t)
      const F = Fr(v(0, 1, -0.12), v(0, 0.12, 1))
      return { root, hips: Fr(v(0, 1, -0.05), v(0, 0.05, 1)), torso: F,
        arms: both((s) => ({ hand: v(X[s] * 2.1, 4.25, -0.9), pole: v(X[s] * 0.3, 0, -1), palm: PALM_IN[s] })),
        legs: both((s) => {
          const kn = v(X[s] * 1.0, 5.0, 5.0)
          return { ankle: kn.clone().add(yz(a).multiplyScalar(4.4)), pole: yz(a + 90), foot: { front: yz(a + 80), up: yz(a + 170) } }
        }) }
    },
  },
  'calf-raise': {
    kit: [{ type: 'step', z: 1.75 }], prop: 'db', view: { az: 72, el: 8 },
    pose(u, h) {
      const t = liftFirst(u), single = h.variant === 'single'
      const pitch = lerp(-24, 34, t) // heel below (−) to up on the toes
      const front = yz(-pitch), up = yz(90 - pitch)
      const ball = (s) => v(X[s] * 1.1, 1.05, 2.0)
      const ankle = (s) => ball(s).sub(front.clone().multiplyScalar(1.55)).add(up.clone().multiplyScalar(0.62))
      const aL = ankle('L')
      const root = v(0, aL.y + 8.45, 0.25)
      const legs = both((s) => ({ ankle: ankle(s), pole: v(X[s] * 0.1, 0, 1), foot: { front, up } }))
      if (single) legs.R = { ankle: hipJ(root, STAND, 'R').add(v(0.2, -5.6, -3.2)), pole: v(0, 0, 1), foot: { front: v(0, -0.6, 0.5), up: v(0, 0.5, 0.6) } }
      return { root, legs, arms: hangArms(root, STAND) }
    },
  },
  'knee-raise': {
    kit: [{ type: 'tower', chair: true, dip: 13.2 }], prop: null, view: { az: 66, el: 6 },
    pose(u) {
      const t = liftFirst(u)
      const F = Fr(v(0, 1, 0.04), v(0, -0.04, 1))
      const root = v(0, 12.0, -1.0)
      const hips = Fr(v(0, 1, lerp(0, -0.45, t)), v(0, lerp(0, 0.45, t), 1))
      const a = lerp(-92, 14, t), b = lerp(-96, -82, t)
      return { root, hips, torso: F,
        arms: both((s) => {
          const sh = shoulder(root, F, s)
          return { hand: v(X[s] * 2.55, 14.25, sh.z + 3.2), pole: v(X[s] * 0.2, -1, -0.4), palm: PALM_IN[s] }
        }),
        legs: both((s) => {
          const kn = hipJ(root, hips, s).add(yz(a, 0).multiplyScalar(4.25))
          return { ankle: kn.add(yz(b).multiplyScalar(4.42)), pole: yz(a + 90), foot: { front: yz(b + 70), up: yz(b + 160) } }
        }) }
    },
  },
  'leg-raise': {
    kit: [{ type: 'tower' }], prop: null, view: { az: 66, el: 6 },
    pose(u) {
      const t = liftFirst(u)
      const F = Fr(v(0, 1, lerp(0.02, -0.22, t)), v(0, lerp(-0.02, 0.22, t), 1))
      const shM = v(0, 16.25 + 0.35 * t, lerp(-0.25, -0.9, t))
      const root = rootAtShoulders(shM, F)
      const hips = Fr(v(0, 1, lerp(0, -0.6, t)), v(0, lerp(0, 0.6, t), 1))
      const a = lerp(-92, 4, t)
      return { root, hips, torso: F,
        arms: both((s) => ({ hand: v(X[s] * 2.9, 21.85, 0), pole: v(X[s], 0, 0.15), palm: v(0, 0, 1) })),
        legs: both((s) => ({ ankle: hipJ(root, hips, s).add(yz(a).multiplyScalar(8.5)), pole: yz(a + 90), foot: { front: yz(a + 50), up: yz(a + 140) } })) }
    },
  },
  'floor-leg-raise': {
    kit: [], prop: null, view: { az: 72, el: 16 },
    pose(u) {
      const t = liftFirst(u), root = v(0, 1.0, 0)
      const a = lerp(5, 84, t) // leg angle above the floor
      return { root, hips: supine, torso: supine,
        arms: both((s) => ({ hand: shoulder(root, supine, s).add(v(X[s] * 1.3, -1.35, 5.3)), pole: v(X[s] * 1, 0.1, 0), palm: v(0, -1, 0) })),
        legs: both((s) => ({ ankle: hipJ(root, supine, s).add(yz(a).multiplyScalar(8.5)), pole: yz(a + 90), foot: { front: yz(a + 60), up: yz(a + 150) } })) }
    },
  },
  'sit-stand': {
    kit: [{ type: 'bench', top: 4.3, z: -4.4, across: true, length: 9 }], prop: null, view: { az: 60, el: 9 },
    pose(u) {
      const k = lowerFirst(u)
      const root = lv(v(0, 9.15, -0.1), v(0, 5.35, -3.0), k)
      const F = Fr(v(0, 1, lerp(0.02, 0.5, k)), v(0, lerp(-0.02, -0.5, k), 1))
      const hips = Fr(v(0, 1, lerp(0, 0.5, k)), v(0, lerp(0, -0.5, k), 1))
      return { root, hips, torso: F, legs: squatLegs(root),
        arms: both((s) => ({ hand: shoulder(root, F, s).add(v(X[s] * -1.1, lerp(-3.6, -0.9, k), lerp(2.6, 4.4, k))), pole: v(X[s] * 0.5, -1, 0), palm: PALM_IN[s] })) }
    },
  },
  'glute-bridge': {
    kit: [], prop: null, view: { az: 72, el: 14 },
    pose(u) {
      const t = liftFirst(u)
      const a = deg(lerp(0, 27, t)) // hips swing up around the shoulders
      const F = Fr(v(0, -Math.sin(a), -Math.cos(a)), v(0, Math.cos(a), -Math.sin(a)))
      const root = rootAtShoulders(v(0, 1.75, -4.55), F).add(v(0, 0.06, 0))
      return { root, hips: F, torso: F,
        arms: both((s) => ({ hand: v(X[s] * 3.3, 0.45, 0.6), pole: v(X[s] * 1, 0.1, 0), palm: v(0, -1, 0) })),
        legs: both((s) => ({ ankle: v(X[s] * 1.25, ANK, 5.0), pole: v(X[s] * 0.1, 1, 0.3), foot: flatFoot(s) })) }
    },
  },
  'dead-bug': {
    kit: [], prop: null, view: { az: 64, el: 16 },
    pose(u) {
      const t = lowerFirst(u), root = v(0, 1.0, 0)
      const leg = (s, k) => {
        const a = lerp(92, 16, k), b = lerp(2, 12, k)
        const kn = hipJ(root, supine, s).add(yz(a).multiplyScalar(4.25))
        return { ankle: kn.add(yz(b).multiplyScalar(4.3)), pole: yz(a - 40), foot: { front: yz(b + 65), up: yz(b + 155) } }
      }
      const arm = (s, k) => ({ hand: shoulder(root, supine, s).add(yz(lerp(90, 168, k)).multiplyScalar(5.6)), pole: v(X[s], 0, 0.2), palm: PALM_IN[s] })
      return { root, hips: supine, torso: supine, arms: { L: arm('L', 0), R: arm('R', t) }, legs: { L: leg('L', t), R: leg('R', 0) } }
    },
  },
  'tri-iso': {
    kit: [{ type: 'tower', z: -7.2, dip: 9.6, bar: 22 }], prop: null, view: { az: 52, el: 10 },
    pose(u) {
      const press = 0.5 - 0.5 * Math.cos(2 * Math.PI * u)
      const root = v(0.6, 9.2 - 0.1 * press, -2.6)
      const F = Fr(v(0, 1, 0.08), v(0, -0.08, 1))
      return { root, hips: STAND, torso: F, legs: standLegs(root, STAND),
        arms: { R: { hand: v(-2.6, 9.75 - 0.08 * press, 0), pole: v(-0.1, 0, -1), palm: v(0, -1, 0) },
          L: { hand: shoulder(root, F, 'L').add(v(0.25, -5.6, 0.3)), pole: v(0.2, 0, -1), palm: PALM_IN.L } } }
    },
  },
  'oh-extension': {
    kit: [{ type: 'bench', top: 4.3, z: -1.5, length: 10 }], prop: 'db', goblet: true, view: { az: 66, el: 10 },
    pose(u) {
      const t = lowerFirst(u), root = v(0, 5.3, 0.0)
      const b = lerp(92, 236, t) // forearm angle in the y–z plane: up, then down behind the head
      const fa = yz(b)
      const hands = both((s) => {
        const el = shoulder(root, STAND, s).add(v(X[s] * -0.9, 2.3, 0.35))
        return el.add(fa.clone().multiplyScalar(3.4)).add(v(X[s] * -0.15, 0, 0))
      })
      return { root, ...seatedLegs(root), blockAxis: fa, blockAt: fa.clone().multiplyScalar(0.3),
        arms: both((s) => ({ hand: hands[s].clone().add(v(X[s] * -0.35, 0, 0)), pole: v(X[s] * 0.25, 1, 0.15), palm: v(-X[s], 0, 0) })) }
    },
  },
  'forearm-rotation': {
    kit: [], prop: 'handle', view: { az: 30, el: 12 },
    pose(u, h) {
      if (h.variant === 'wrist') return wristCurl(u, h)
      const phi = deg(78 * Math.sin(2 * Math.PI * u)), root = v(0, 9.2, 0)
      const circles = h.variant === 'circles'
      return { root, legs: standLegs(root, STAND),
        arms: both((s) => {
          const el = shoulder(root, STAND, s).add(v(X[s] * 0.3, -2.42, 0.25))
          // palm turns from thumbs-up toward palm down (+phi) and palm up (−phi)
          const palm = v(-X[s] * Math.cos(phi), -Math.sin(phi), 0)
          if (circles) {
            const c = 2 * Math.PI * u
            return { hand: el.clone().add(v(X[s] * 0.35, 0.05, 3.0)), pole: v(0, -0.3, -1), palm: v(-X[s], 0, 0), aim: v(X[s] * 0.35 * Math.cos(c), 0.35 * Math.sin(c), 1) }
          }
          return { hand: el.clone().add(v(X[s] * 0.35, 0.05, 3.42)), pole: v(0, -0.3, -1), palm }
        }) }
    },
  },
}

/** Hanging from the pull-up bar: t 0 = arms straight, 1 = chin over the bar. */
function hang(t, chin) {
  const F = Fr(v(0, 1, lerp(0.02, 0.24, t)), v(0, lerp(-0.02, -0.24, t), 1))
  const shM = v(0, lerp(16.25, 19.9, t), lerp(-0.25, -1.55, t))
  const root = rootAtShoulders(shM, F)
  const w = chin ? 1.9 : 3.1
  return { root, hips: F, torso: F, head: t > 0.6 ? Fr(v(0, 1, 0.1), v(0, -0.1, 1)) : undefined,
    arms: both((s) => ({ hand: v(X[s] * w, 21.85, 0), pole: chin ? v(X[s] * 0.35, -0.2, 1) : v(X[s], -0.1, 0.25), palm: chin ? v(0, 0, -1) : v(0, 0, 1) })),
    legs: both((s) => ({ ankle: hipJ(root, F, s).add(v(X[s] * -0.35, -7.9, -2.4)), pole: v(0, 0, 1), foot: { front: v(0, -0.75, 0.6), up: v(0, 0.6, 0.75) } })) }
}

/** Seated on a bench edge with feet flat in front. */
function seatedLegs(root) {
  return { hips: Fr(v(0, 1, -0.05), v(0, 0.05, 1)), torso: STAND,
    legs: both((s) => ({ ankle: v(X[s] * 2.0, ANK, root.z + 4.9), pole: v(X[s] * 0.2, 0.3, 1), foot: flatFoot(s) })) }
}

/** Squat legs: wide stance, toes and knees out. */
function squatLegs(root) {
  return both((s) => ({ ankle: v(X[s] * 2.2, ANK, 0.4), pole: v(X[s] * 0.35, 0, 1), foot: flatFoot(s, v(X[s] * 0.25, 0, 1)) }))
}

/** Barbell back squat: bar across the upper back, hands wide. */
function backSquat(k) {
  const root = lv(v(0, 9.15, 0), v(0, 5.7, -2.6), k)
  const F = Fr(v(0, 1, lerp(0.08, 0.75, k)), v(0, lerp(-0.08, -0.75, k), 1))
  const hips = Fr(v(0, 1, lerp(0.05, 1.1, k)), v(0, lerp(-0.05, -1.1, k), 1))
  const neck = root.clone().add(F.w(0, 5.2, -0.6))
  return { root, hips, torso: F, legs: squatLegs(root),
    arms: both((s) => ({ hand: neck.clone().add(F.w(X[s] * 3.6, 0.15, -0.35)), pole: F.w(X[s] * 0.4, -1, -0.5), palm: F.front.clone() })) }
}

/** Barbell hip thrust: upper back on a bench edge, bar over the hips. t 0 = hips up. */
function hipThrust(t) {
  const shM = v(0, 5.0, -3.4)
  const up = lv(v(0, 0.1, -1), v(0, 0.62, -0.78), t).normalize()
  const F = Fr(up, v(0, 1, 0))
  const root = rootAtShoulders(shM, F)
  const bar = root.clone().add(F.w(0, -0.2, 2.05))
  return { root, hips: F, torso: F, thrustBar: bar,
    arms: both((s) => ({ hand: bar.clone().add(v(X[s] * 3.0, 0.1, 0)), pole: v(X[s] * 0.6, 0.6, -0.6), palm: v(0, -1, 0.3) })),
    legs: both((s) => ({ ankle: v(X[s] * 1.9, ANK, root.z + 5.2), pole: v(X[s] * 0.15, 1, 0.2), foot: flatFoot(s) })) }
}

/** Braced on a bench with the left knee and hand; the right arm rows or kicks back. */
function braced(u, h, kind) {
  const t = liftFirst(u)
  const F = Fr(v(0, 0.2, 1), v(0, -1, 0.2))
  const shM = v(0.5, 10.1, 1.6)
  const root = rootAtShoulders(shM, F)
  const shR = shoulder(root, F, 'R')
  let arm
  if (kind === 'row') {
    if (h.variant === 'barbell') return bentRow(t)
    arm = { hand: lv(shR.clone().add(v(-0.2, -5.6, 0.2)), shR.clone().add(v(-0.5, -1.7, -2.6)), t), pole: v(-0.2, lerp(-0.1, 1, t), -1), palm: v(1, 0, 0) }
  } else {
    const ua = v(-0.12, 0.42, -0.9).normalize(), el = shR.clone().add(ua.clone().multiplyScalar(2.45))
    const fa = lv(v(0, -1, 0.05), ua, t).normalize()
    arm = { hand: el.add(fa.multiplyScalar(3.43)), pole: v(0, 1, 0.3), palm: v(1, 0, 0) }
  }
  return { root, hips: Fr(v(0, 0.35, 1), v(0, -1, 0.35)), torso: F,
    arms: { R: arm, L: { hand: v(2.3, 4.4, shM.z + 0.4), pole: v(0.3, 0, -1), palm: v(0, -1, 0) } },
    legs: { R: { ankle: v(-1.25, ANK, -2.0), pole: v(-0.1, 0, 1), foot: flatFoot('R') },
      L: { ankle: v(2.2, 4.3 + 0.75, -6.4), pole: v(0, -1, 0.2), foot: { front: v(0, -0.4, -1), up: v(0, -1, 0.4) } } } }
}

/** Barbell bent-over row: hinged to about 45°, both hands on the bar. t 0 = arms hanging. */
function bentRow(t) {
  const a = 40, F = Fr(yz(a), yz(a - 90))
  const root = v(0, 8.7, -1.6)
  return { root, hips: F, torso: F, legs: standLegs(root, STAND, { z: 1.9 }),
    arms: both((s) => {
      const sh = shoulder(root, F, s)
      return { hand: lv(sh.clone().add(v(X[s] * 0.6, -5.45, 0.3)), sh.clone().add(v(X[s] * 0.45, -2.6, -1.4)), t), pole: v(X[s] * 0.4, lerp(0, 1, t), -1), palm: v(0, 0, -1) }
    }) }
}

/** Seated wrist curl: forearms along the thighs, the hand rolls over the knee. */
function wristCurl(u, h) {
  const t = liftFirst(u), root = v(0, 5.3, 0.0)
  const F = Fr(v(0, 0.86, 0.5), v(0, -0.5, 0.86))
  const up = h.grip !== 'down'
  const b = lerp(-62, 42, t) // fingers below the forearm (−) to curled up (+)
  return { root, hips: Fr(v(0, 1, 0.15), v(0, -0.15, 1)), torso: F,
    legs: both((s) => ({ ankle: v(X[s] * 1.6, ANK, root.z + 4.9), pole: v(X[s] * 0.1, 0.3, 1), foot: flatFoot(s) })),
    arms: both((s) => {
      const wr = v(X[s] * 1.15, 6.15, 4.55)
      const aim = yz(b), hand = wr.clone().add(aim.clone().multiplyScalar(0.75))
      return { hand, aim, pole: v(X[s] * 0.2, 1, -0.4), palm: up ? yz(b + 90) : yz(b - 90) }
    }) }
}

/**
 * What the figure holds for an exercise: { prop, mode: 'pair' | 'bar' | 'goblet', hands, grip, variant }.
 * Exercise ids that share an animation but move differently pick a variant.
 */
const VARIANT = { 'bb-row': 'barbell', 'db-bent-row': 'barbell', 'bb-hip-thrust': 'thrust', 'bb-squat': 'back', 'rear-delt-fly': 'fly', 'sl-calf-raise': 'single',
  'close-grip-pushup': 'close', 'wrist-curl': 'wrist', 'reverse-wrist-curl': 'wrist', 'wrist-circles': 'circles' }
const LOAD_PROP = { powerblock: 'db', ezbar: 'ez', bar: 'bar', handle: 'handle' }
export function holdFor(key, ex = {}) {
  const def = POSES[key]
  const variant = VARIANT[ex.id]
  let prop = ex.load ? LOAD_PROP[ex.load] ?? null : def.prop ?? null
  if (key === 'forearm-rotation' && variant === 'wrist') prop = 'db'
  const grip = ex.grip ?? (ex.id === 'reverse-wrist-curl' ? 'down' : undefined)
  let mode = 'pair', hands = ['L', 'R']
  if (prop === 'ez' || prop === 'bar') mode = 'bar'
  else if (prop === 'db' && def.goblet && variant !== 'back') mode = 'goblet'
  else if (prop && def.one && (ex.perSide || !ex.load)) hands = [def.one]
  if (variant === 'single' && prop) hands = ['L']
  return { prop, mode, hands, grip, variant }
}
