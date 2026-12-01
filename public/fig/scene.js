// Scenes for the 3D exercise demos: equipment, what the hands hold, and the posed figure.
// Nothing here touches WebGL, so the same scenes can be checked outside a browser.
import * as THREE from './three.module.min.js'
import { POSES, holdFor } from './poses.js'

const C = { pad: '#8593a6', steel: '#c3ccd6', dark: '#3b4654', weight: '#f07238', handle: '#eef2f6', floor: '#5d6a7c', line: '#10151c' }
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.1, ...o })
const M = { pad: mat(C.pad, { roughness: 0.85 }), steel: mat(C.steel, { metalness: 0.45, roughness: 0.35 }), dark: mat(C.dark), weight: mat(C.weight, { roughness: 0.45 }),
  handle: mat(C.handle, { metalness: 0.5, roughness: 0.3 }), floor: mat(C.floor, { roughness: 1 }) }
export const LINE = new THREE.MeshBasicMaterial({ color: C.line, side: THREE.BackSide })
export const BODY_LINE = (() => {
  const m = new THREE.MeshBasicMaterial({ color: C.line, side: THREE.BackSide })
  m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <skinning_vertex>', '#include <skinning_vertex>\n  transformed += normalize(objectNormal) * 0.05;') }
  return m
})()

/** A solid with a dark outline: a slightly bigger copy drawn inside out. */
function solid(geo, m, grow = 0.07) {
  const o = new THREE.Mesh(geo, m)
  geo.computeBoundingBox()
  const s = geo.boundingBox.getSize(new THREE.Vector3())
  const e = new THREE.Mesh(geo, LINE)
  e.scale.set(1 + 2 * grow / Math.max(s.x, 0.05), 1 + 2 * grow / Math.max(s.y, 0.05), 1 + 2 * grow / Math.max(s.z, 0.05))
  e.userData.outline = true
  o.add(e)
  return o
}
const V = (a) => (a.isVector3 ? a.clone() : new THREE.Vector3(a[0], a[1], a[2]))
/** A box from corner-free numbers: centre and size. */
function box(c, s, m = M.pad) { const o = solid(new THREE.BoxGeometry(s[0], s[1], s[2]), m); o.position.copy(V(c)); return o }
/** A round bar between two points. */
function rod(a, b, r, m = M.steel, sides = 12) {
  const A = V(a), Bv = V(b), d = Bv.clone().sub(A)
  const o = solid(new THREE.CylinderGeometry(r, r, d.length(), sides), m, 0.05)
  o.position.copy(A.add(Bv).multiplyScalar(0.5))
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())
  return o
}

// ---- equipment. Units are about 10 cm; the floor is y = 0.
export const KIT = {
  /** Flat bench along z (or x with `across`), top at y. */
  bench({ x = 0, z = 0, top = 4.3, length = 12, across = false }) {
    const g = new THREE.Group()
    const L = across ? [length, 0.6, 2.8] : [2.8, 0.6, length]
    g.add(box([x, top - 0.3, z], L))
    for (const s of [-1, 1]) {
      const p = across ? [x + s * (length / 2 - 1.2), 0, z] : [x, 0, z + s * (length / 2 - 1.2)]
      g.add(rod([p[0], 0.35, p[2]], [p[0], top - 0.6, p[2]], 0.28, M.steel, 8))
      g.add(across ? box([p[0], 0.2, p[2]], [0.5, 0.4, 3.2], M.steel) : box([p[0], 0.2, p[2]], [3.2, 0.4, 0.5], M.steel))
    }
    return g
  },
  /** Adjustable bench: seat from z0 forward, back pad hinged at z0 rising toward -z at `angle` degrees above level. */
  incline({ z0 = 0, top = 4.4, angle = 45, back = 7.5, seat = 3.6, x = 0 }) {
    const g = new THREE.Group()
    g.add(box([x, top - 0.3, z0 + seat / 2], [2.8, 0.6, seat]))
    const a = (angle * Math.PI) / 180, d = new THREE.Vector3(0, Math.sin(a), -Math.cos(a))
    const n = new THREE.Vector3(0, Math.cos(a), Math.sin(a))
    const p = box([0, 0, 0], [3.0, 0.6, back])
    p.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), d)
    p.position.copy(new THREE.Vector3(x, top, z0).add(d.clone().multiplyScalar(back / 2 + 0.2)).add(n.clone().multiplyScalar(-0.3)))
    g.add(p)
    g.add(rod([x, 0.3, z0 + seat / 2], [x, top - 0.6, z0 + seat / 2], 0.28, M.steel, 8))
    g.add(rod([x, 0.3, z0 - 3], [x, top - 0.6, z0 - 0.3], 0.28, M.steel, 8))
    g.add(box([x, 0.2, z0 + seat / 2], [3.2, 0.4, 0.5], M.steel), box([x, 0.2, z0 - 3], [3.2, 0.4, 0.5], M.steel))
    return g
  },
  /** Power tower: uprights behind (z = back), pull-up bar, dip handles, captain's-chair pads. */
  tower({ z = -2.2, bar = 22, dip = 12.5, chair = false, handles = true, pushup = false }) {
    const g = new THREE.Group(), X = 4.6
    for (const s of [-1, 1]) {
      g.add(rod([s * X, 0.2, z], [s * X, bar + 0.6, z], 0.35, M.steel, 10))
      g.add(rod([s * X, 0.25, z - 3.5], [s * X, 0.25, z + 4.5], 0.3, M.steel, 10))
      g.add(rod([s * X, bar, z], [s * X, bar, 0], 0.28, M.steel, 8))
      if (handles) g.add(rod([s * X, dip, z], [s * 2.6, dip, z], 0.25, M.steel, 8), rod([s * 2.6, dip, z], [s * 2.6, dip, 1.4], 0.3, M.dark, 10))
      if (chair) g.add(box([s * 2.6, dip + 0.55, z + 1.9], [1.1, 0.5, 3.6], M.pad))
      if (pushup) g.add(rod([s * 2.6, 1.2, z + 7.4], [s * 2.6, 1.2, z + 8.8], 0.25, M.dark, 10), rod([s * 2.6, 0.2, z + 7.2], [s * 2.6, 1.0, z + 7.2], 0.2), rod([s * 2.6, 0.2, z + 9.0], [s * 2.6, 1.0, z + 9.0], 0.2))
    }
    g.add(rod([-X - 0.6, bar, 0], [X + 0.6, bar, 0], 0.22, M.handle, 12))
    g.add(rod([-X, dip - 2, z], [X, dip - 2, z], 0.3, M.steel, 8))
    if (chair) g.add(box([0, dip - 1.2, z + 0.2], [3.0, 5.2, 0.6], M.pad))
    return g
  },
  /** Push-up handles on the floor at hands x = ±w, centred on z. */
  pushupHandles({ w = 2.6, z = 0, y = 1.2 }) {
    const g = new THREE.Group()
    for (const s of [-1, 1]) g.add(rod([s * w, y, z - 0.7], [s * w, y, z + 0.7], 0.25, M.dark, 10), rod([s * w, 0.15, z - 0.9], [s * w, y - 0.1, z - 0.9], 0.18), rod([s * w, 0.15, z + 0.9], [s * w, y - 0.1, z + 0.9], 0.18), box([s * w, 0.1, z], [1.2, 0.2, 2.2], M.steel))
    return g
  },
  /** Low step for calf raises. */
  step({ z = 1.6, w = 6, d = 2.4, h = 1.0 }) { return box([0, h / 2, z], [w, h, d], M.pad) },
  /** Leg attachment at a bench end: pivot (y, z) on the x axis, roller pad at `roll`, plate horn opposite. */
  legArm({ pivot, ang, len = 4.3 }) {
    const g = new THREE.Group(), P = V(pivot)
    const d = new THREE.Vector3(0, Math.sin(ang), Math.cos(ang))
    const end = P.clone().add(d.clone().multiplyScalar(len)), load = P.clone().add(d.clone().multiplyScalar(len * 0.72))
    g.add(rod(P.toArray(), end.toArray(), 0.25, M.steel, 8))
    g.add(rod([-1.9, end.y, end.z], [1.9, end.y, end.z], 0.55, M.pad, 14))
    // plates on short horns either side of the arm, outside the legs
    g.add(rod([-2.9, load.y, load.z], [2.9, load.y, load.z], 0.18, M.steel, 8))
    for (const s of [-1, 1]) g.add(rod([s * 2.2, load.y, load.z], [s * 2.6, load.y, load.z], 0.75, M.weight, 20))
    g.add(rod([-1.5, P.y, P.z], [1.5, P.y, P.z], 0.3, M.dark, 10))
    return g
  },
}

// ---- what the hands hold
function powerblock() {
  const g = new THREE.Group() // axis: x across the hand; y along the fingers; z out of the palm
  g.add(rod([-0.9, 0, 0], [0.9, 0, 0], 0.17, M.handle))
  for (const s of [-1, 1]) g.add(box([s * 1.3, 0, 0], [0.8, 1.5, 1.5], M.weight))
  for (const [y, z] of [[0.7, 0.7], [0.7, -0.7], [-0.7, 0.7], [-0.7, -0.7]]) g.add(rod([-0.95, y, z], [0.95, y, z], 0.09, M.dark, 6))
  return g
}
function bar(len, plate, ez) {
  const g = new THREE.Group() // axis x, centred
  if (ez) {
    const k = [[-len / 2, 0], [-1.9, 0], [-1.3, 0.35], [-0.6, -0.3], [0.6, -0.3], [1.3, 0.35], [1.9, 0], [len / 2, 0]]
    for (let i = 0; i + 1 < k.length; i++) g.add(rod([k[i][0], k[i][1], 0], [k[i + 1][0], k[i + 1][1], 0], 0.14, M.handle, 8))
  } else g.add(rod([-len / 2, 0, 0], [len / 2, 0, 0], 0.15, M.handle, 10))
  for (const s of [-1, 1]) {
    g.add(rod([s * (len / 2 - 1.3), 0, 0], [s * (len / 2 - 0.5), 0, 0], plate, M.weight, 24))
    g.add(rod([s * (len / 2 - 1.5), 0, 0], [s * (len / 2 - 1.35), 0, 0], 0.4, M.dark, 12))
  }
  return g
}
function oneEnd() {
  const g = new THREE.Group() // rod from the fist out of the thumb side (x), plates at the end
  g.add(rod([-0.4, 0, 0], [3.4, 0, 0], 0.15, M.handle, 10), rod([2.6, 0, 0], [3.2, 0, 0], 1.1, M.weight, 20))
  return g
}
const PROP = { db: powerblock, ez: () => bar(9.6, 1.1, true), bar: () => bar(17, 2.2, false), handle: oneEnd }

/** Orient a prop built along x/y/z to a hand frame (across, along, palm). */
function toHand(o, h) {
  o.position.copy(h.p)
  o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(h.across, h.along, h.palm))
}

/**
 * One exercise view: equipment, the figure and its props, posed at u (0…1 through the rep).
 * `ex` may give `load`, `id`, `perSide`; without it the animation's usual props are used.
 */
export function makeView(body, key, ex = {}) {
  const def = POSES[key]
  const g = new THREE.Group()
  const fig = body.figure(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.06 }), BODY_LINE)
  g.add(fig.holder)
  const floor = new THREE.Mesh(new THREE.CircleGeometry(16, 48), M.floor)
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.02
  g.add(floor)
  const hold = holdFor(key, ex)
  const kit = typeof def.kit === 'function' ? def.kit(hold) : def.kit ?? []
  for (const k of kit) { const o = KIT[k.type](k); o.userData.kit = true; g.add(o) }
  const props = []
  if (hold.prop && hold.hands.length) {
    const n = hold.mode === 'pair' ? hold.hands.length : 1
    for (let i = 0; i < n; i++) { const p = PROP[hold.prop](); props.push(p); g.add(p) }
  }
  let arm = null
  const v = {
    group: g, fig, def, hold, view: def.view,
    update(u) {
      const spec = def.pose(u, hold)
      body.pose(fig, spec)
      if (arm) g.remove(arm)
      if (def.legArm) { arm = KIT.legArm(def.legArm(u)); g.add(arm) }
      if (!props.length) { /* nothing held */ } else if (hold.mode === 'pair') hold.hands.forEach((s, i) => toHand(props[i], body.hand(fig, s)))
      else if (props.length) {
        const L = body.hand(fig, 'L'), R = body.hand(fig, 'R')
        const p = L.p.clone().add(R.p).multiplyScalar(0.5)
        if (hold.mode === 'bar') {
          const ax = R.p.clone().sub(L.p).normalize().negate()
          const up = L.along.clone().add(R.along).normalize()
          const z = new THREE.Vector3().crossVectors(ax, up).normalize()
          props[0].position.copy(p)
          props[0].quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(ax, new THREE.Vector3().crossVectors(z, ax), z))
        } else {
          // one block held upright between both hands (goblet): its handle axis runs along the forearms
          const ax = spec.blockAxis ? V(spec.blockAxis).normalize() : new THREE.Vector3(0, 1, 0)
          const side = L.p.clone().sub(R.p).normalize()
          props[0].position.copy(p.add(V(spec.blockAt ?? [0, 0, 0])))
          const y = new THREE.Vector3().crossVectors(ax, side).normalize()
          props[0].quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(ax, y, new THREE.Vector3().crossVectors(ax, y)))
        }
      }
      g.updateMatrixWorld(true)
      return spec
    },
    /** World joints for the form ring. */
    joint(j, s) { return body.joint(fig, j, s) },
  }
  return v
}

/** Points that bound a view over a whole rep (figure vertices thinned, plus equipment and props). */
export function boundsOf(v, body, samples = [0, 0.35, 0.65, 1]) {
  const pts = []
  const p = new THREE.Vector3()
  const box3 = new THREE.Box3()
  for (const u of samples) {
    v.update(u)
    for (let i = 0; i < body.nv; i += 7) { v.fig.mesh.getVertexPosition(i, p); pts.push(p.clone().applyMatrix4(v.fig.mesh.matrixWorld)) }
    const skip = v.def.fit === 'figure' ? new Set() : null
    if (skip) v.group.children.forEach((c) => { if (c.userData.kit) c.traverse((o) => skip.add(o)) })
    v.group.traverse((o) => {
      if (skip?.has(o)) return
      if (!o.isMesh || o.isSkinnedMesh || o.userData.outline || o.geometry.type === 'CircleGeometry') return
      box3.setFromObject(o)
      for (const x of [box3.min.x, box3.max.x]) for (const y of [box3.min.y, box3.max.y]) for (const z of [box3.min.z, box3.max.z]) pts.push(new THREE.Vector3(x, y, z))
    })
  }
  return pts
}

/**
 * A camera that fits `pts` seen from azimuth/elevation (degrees; az 0 looks at the figure's front),
 * for an aspect ratio, leaving `margin` of the frame free around them.
 */
export function fitCamera(cam, pts, az, el, aspect, margin = 0.08) {
  const a = (az * Math.PI) / 180, e = (el * Math.PI) / 180
  const d = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)) // toward the camera
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), d).normalize()
  const up = new THREE.Vector3().crossVectors(d, right)
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
  for (const p of pts) { const x = p.dot(right), y = p.dot(up); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
  const centre = right.clone().multiplyScalar((x0 + x1) / 2).add(up.clone().multiplyScalar((y0 + y1) / 2))
  const tv = Math.tan((cam.fov * Math.PI) / 360) * (1 - 2 * margin), th = tv * aspect
  let D = 0
  for (const p of pts) {
    const q = p.clone().sub(centre)
    const x = Math.abs(q.dot(right)), y = Math.abs(q.dot(up)), z = q.dot(d)
    D = Math.max(D, z + x / th, z + y / tv)
  }
  cam.aspect = aspect
  cam.position.copy(centre).add(d.multiplyScalar(D))
  cam.up.set(0, 1, 0)
  cam.lookAt(centre)
  cam.updateProjectionMatrix()
  return cam
}
