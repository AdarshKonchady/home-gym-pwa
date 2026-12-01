// The 3D exercise figure: a CC0 MakeHuman body, muscle regions, and a small rig that poses it from
// world-space targets (hands, ankles, hips) with two-bone IK. World units are about 10 cm; the floor is y = 0
// and the figure faces +z when standing.
import * as THREE from './three.module.min.js'

const V = (a) => (a.isVector3 ? a.clone() : new THREE.Vector3(a[0], a[1], a[2]))
const nrm = (v) => v.clone().normalize()
/** Unit part of `v` at right angles to unit `d` (falls back to any perpendicular). */
function perp(v, d) {
  const p = v.clone().sub(d.clone().multiplyScalar(v.dot(d)))
  if (p.lengthSq() < 1e-8) p.copy(Math.abs(d.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)).sub(d.clone().multiplyScalar(d.y))
  return p.normalize()
}
/** Rotation whose columns are (a, b ⊥ a, a × b): the frame of a bone pointing along a with b as its side. */
function frame(a, b) {
  const x = nrm(a), y = perp(b, x), z = new THREE.Vector3().crossVectors(x, y)
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z))
}
/** Rotation taking frame (a0, b0) onto (a1, b1). */
const align = (a0, b0, a1, b1) => frame(a1, b1).multiply(frame(a0, b0).invert())

/** Middle joint of a two-bone chain from s toward t, bending toward `pole`. */
function ik(s, t, a, b, pole) {
  const st = t.clone().sub(s)
  const d = Math.min(Math.max(st.length(), Math.abs(a - b) + 1e-3), a + b - 1e-3)
  const ax = st.lengthSq() > 1e-9 ? st.normalize() : new THREE.Vector3(0, -1, 0)
  const along = (a * a - b * b + d * d) / (2 * d)
  const h = Math.sqrt(Math.max(0, a * a - along * along))
  return s.clone().add(ax.clone().multiplyScalar(along)).add(perp(V(pole), ax).multiplyScalar(h))
}

export function makeBody(data) {
  const bones = data.bones, NB = bones.length
  const B = Object.fromEntries(bones.map((b, i) => [b.name, i]))
  const head = bones.map((b) => V(b.head)), tail = bones.map((b) => V(b.tail))
  const len = (n) => head[B[n]].distanceTo(tail[B[n]])
  const dir = (from, to) => nrm(to.clone().sub(from))
  const geo0 = new THREE.BufferGeometry()
  geo0.setAttribute('position', new THREE.Float32BufferAttribute(data.pos, 3))
  geo0.setIndex(data.idx)
  geo0.computeVertexNormals()
  const P = geo0.attributes.position, N = geo0.attributes.normal
  const nv = P.count

  // ---- muscle regions from the rest pose: dominant bone, surface normal and height
  const region = new Array(nv)
  const hy = (n) => head[B[n]].y
  const yChestTop = hy('neck01') - 0.3, yChestBot = hy('spine02') + 0.15
  const yWaist = hy('spine04') + 0.2, yCrotch = hy('upperleg02.L') - 0.9
  const SHX = head[B['shoulder01.L']].x
  for (let i = 0; i < nv; i++) {
    const bn = bones[data.si[i * 4]].name
    const x = P.getX(i), y = P.getY(i), nz = N.getZ(i), nx = N.getX(i)
    const ax = Math.abs(x)
    let r = 'skin'
    if (bn.startsWith('shoulder01') || (bn.startsWith('upperarm01') && y > hy('upperarm01.L') - 0.55)) r = nz < -0.35 ? 'reardelts' : 'shoulders'
    else if (bn.startsWith('upperarm')) r = nz > 0.05 || (nz > -0.25 && Math.sign(nx) !== Math.sign(x)) ? 'biceps' : 'triceps'
    else if (bn.startsWith('lowerarm') || bn.startsWith('wrist')) r = 'forearms'
    else if (bn.startsWith('upperleg') && y < yCrotch) r = nz > -0.15 ? 'quads' : 'hamstrings'
    else if (bn.startsWith('lowerleg')) r = nz < -0.1 && y > hy('lowerleg02.L') - 0.6 ? 'calves' : 'skin'
    else if (bn.startsWith('neck') || bn === 'head' || bn.startsWith('foot')) r = 'skin'
    else if (y < yWaist) r = nz < -0.05 ? 'glutes' : 'trunks'
    else if (nz > 0.12 && ax < SHX + 0.35 && y > yChestBot + 0.3 * (ax / SHX) && y < yChestTop - 0.45 * (ax / SHX) ** 1.5) r = 'chest'
    else if (nz > 0.2 && y <= yChestBot) r = 'abs'
    else if (nz < -0.1 || Math.abs(nx) > 0.75) r = 'back'
    if (r === 'glutes' && y < yCrotch - 0.2) r = 'hamstrings'
    if (r === 'forearms' && bn.startsWith('wrist')) r = 'hand'
    region[i] = r
  }

  // mesh edges, for softening colour borders
  const ix = data.idx, E = new Uint32Array(ix.length * 2), deg = new Float32Array(nv)
  for (let t = 0; t < ix.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const a = ix[t + k], b = ix[t + (k + 1) % 3], o = (t + k) * 2
      E[o] = a; E[o + 1] = b; deg[a]++; deg[b]++
    }
  }
  const BASE = new THREE.Color('#bcc3cb'), TRUNK = new THREE.Color('#2f6fd0'), ACC = new THREE.Color('#a6e22e'), REST = new THREE.Color('#8f98a3')
  const cache = new Map()
  /** Vertex colours (linear RGB) for a shade map like { chest: 'work', shoulders: 'help', back: 'rest' }. */
  function colours(shade, effort) {
    const key = JSON.stringify(shade) + Math.round(effort * 20)
    if (cache.has(key)) return cache.get(key)
    let col = new Float32Array(nv * 3)
    const c = new THREE.Color()
    for (let i = 0; i < nv; i++) {
      const r = region[i]
      const s = shade[r] ?? (r === 'reardelts' && shade.shoulders ? 'help' : null)
      c.copy(r === 'trunks' || (r === 'glutes' && !shade.glutes) ? TRUNK : BASE)
      if (s === 'work') c.lerp(ACC, 0.6 + 0.4 * effort)
      else if (s === 'help') c.lerp(ACC, 0.35)
      else if (s === 'rest') c.copy(REST)
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b
    }
    for (let pass = 0; pass < 2; pass++) {
      const acc = new Float32Array(nv * 3)
      for (let i = 0; i < nv * 3; i++) acc[i] = col[i] * deg[(i / 3) | 0]
      for (let e = 0; e < E.length; e += 2) {
        const a = E[e] * 3, b = E[e + 1] * 3
        for (let k = 0; k < 3; k++) { acc[a + k] += col[b + k]; acc[b + k] += col[a + k] }
      }
      for (let i = 0; i < nv * 3; i++) acc[i] /= 2 * deg[(i / 3) | 0]
      col = acc
    }
    if (cache.size > 200) cache.clear()
    cache.set(key, col)
    return col
  }
  function paint(f, shade, effort) {
    f.geo.attributes.color.array.set(colours(shade, effort))
    f.geo.attributes.color.needsUpdate = true
  }

  // ---- a skinned figure: holder (placement) > mesh > bones, with an inside-out outline copy
  function figure(material, outline) {
    const geo = geo0.clone()
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(data.si, 4))
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(data.sw, 4))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(nv * 3), 3))
    const bs = bones.map((b) => { const o = new THREE.Bone(); o.name = b.name; return o })
    bones.forEach((b, i) => {
      const p = head[i].clone()
      if (b.parent >= 0) { p.sub(head[b.parent]); bs[b.parent].add(bs[i]) }
      bs[i].position.copy(p)
    })
    const mesh = new THREE.SkinnedMesh(geo, material)
    mesh.frustumCulled = false
    mesh.add(bs[0])
    mesh.bind(new THREE.Skeleton(bs))
    const holder = new THREE.Group()
    holder.add(mesh)
    if (outline) {
      const edge = new THREE.SkinnedMesh(geo, outline)
      edge.frustumCulled = false
      edge.userData.outline = true
      mesh.add(edge)
      edge.bind(mesh.skeleton, mesh.bindMatrix)
    }
    return { geo, bones: bs, mesh, holder, body: [], pos: [] }
  }

  // ---- rest frames for the rig
  const S = (n) => head[B[n]]
  const UA = { L: len('upperarm01.L') + len('upperarm02.L') }, FA = { L: len('lowerarm01.L') + len('lowerarm02.L') }
  const HAND = 0.75 // grip centre past the wrist joint
  const TH = len('upperleg01.L') + len('upperleg02.L'), SHN = len('lowerleg01.L') + len('lowerleg02.L')
  const rest = {}
  for (const s of ['L', 'R']) {
    const up0 = dir(S('upperarm01.' + s), S('lowerarm01.' + s)), fo0 = dir(S('lowerarm01.' + s), S('wrist.' + s))
    const pole0 = perp(fo0, up0).negate() // elbow tip points away from the bend
    // palm normal: thinnest spread of the hand's vertices across the hand's length
    const w = B['wrist.' + s], hd = dir(head[w], tail[w])
    const pts = []
    for (let i = 0; i < nv; i++) if (data.si[i * 4] === w) pts.push(new THREE.Vector3(P.getX(i), P.getY(i), P.getZ(i)))
    const c = pts.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(pts.length)
    let best = null, bestV = Infinity
    const e1 = perp(new THREE.Vector3(0, 1, 0), hd), e2 = new THREE.Vector3().crossVectors(hd, e1)
    for (let k = 0; k < 90; k++) {
      const a = (k / 90) * Math.PI, n = e1.clone().multiplyScalar(Math.cos(a)).add(e2.clone().multiplyScalar(Math.sin(a)))
      let v = 0
      for (const p of pts) v += (p.clone().sub(c).dot(n)) ** 2
      if (v < bestV) { bestV = v; best = n }
    }
    // the palm side faces down and in at rest (A-pose)
    if (best.y > 0) best.negate()
    const legUp0 = dir(S('upperleg01.' + s), S('lowerleg01.' + s)), shin0 = dir(S('lowerleg01.' + s), S('foot.' + s))
    const knee0 = perp(new THREE.Vector3(0, 0, 1), legUp0)
    const fd = B['foot.' + s]
    const foot0 = perp(dir(head[fd], tail[fd]), new THREE.Vector3(0, 1, 0)) // toe direction, level
    rest[s] = { up0, fo0, pole0, hinge0: new THREE.Vector3().crossVectors(pole0, up0).normalize(), palm0: best, hd0: hd,
      legUp0, shin0, knee0, kHinge0: new THREE.Vector3().crossVectors(knee0, legUp0).normalize(), foot0 }
  }
  UA.R = UA.L; FA.R = FA.L

  const Q = () => new THREE.Quaternion()
  const restDir = bones.map((b, i) => dir(head[i], tail[i]))
  /** Body-space rotation for a body frame { up, front } (rest: up +y, front +z). */
  const bodyQ = (o) => (o ? align(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), V(o.up), V(o.front)) : null)

  /**
   * Pose a figure. spec: { root: [x,y,z] world position of the pelvis root, hips: {up, front}, torso: {up, front},
   * head: {up, front}, arms: { L|R: { hand, pole, palm, aim } }, legs: { L|R: { ankle, pole, foot: {front, up} } } }.
   * Hands, ankles and poles are world positions/directions. Missing limbs hang at rest relative to their parent.
   */
  function pose(f, spec) {
    const body = f.body, pos = f.pos
    const qh = bodyQ(spec.hips) ?? Q(), qt = bodyQ(spec.torso) ?? qh, qn = bodyQ(spec.head)
    const set = {}
    set[B.root] = qh
    set[B.spine05] = qt
    if (qn) set[B.neck02] = qn
    const fk = (upto) => {
      for (let i = 0; i <= upto; i++) {
        const p = bones[i].parent
        if (set[i]) body[i] = set[i]
        else body[i] = p >= 0 ? body[p] : Q()
        pos[i] = p >= 0 ? pos[p].clone().add(head[i].clone().sub(head[p]).applyQuaternion(body[p])) : V(spec.root ?? [0, 9.3, 0])
      }
    }
    fk(NB - 1)
    for (const s of ['L', 'R']) {
      const r = rest[s], a = spec.arms?.[s]
      if (a) {
        const sh = pos[B['upperarm01.' + s]], hand = V(a.hand)
        const pole = V(a.pole ?? [0, 0, -1])
        let el, df, dh
        if (a.aim) {
          // the hand bends at the wrist: aim is where the fingers point
          dh = nrm(V(a.aim))
          const wr = hand.clone().sub(dh.clone().multiplyScalar(HAND))
          el = ik(sh, wr, UA[s], FA[s], pole); df = dir(el, wr)
        } else { el = ik(sh, hand, UA[s], FA[s] + HAND, pole); df = dir(el, hand); dh = df }
        const du = dir(sh, el)
        const qu = align(r.up0, r.pole0, du, pole)
        const hinge = new THREE.Vector3().crossVectors(perp(pole, du), du).normalize()
        const qf = align(r.fo0, r.hinge0, df, hinge)
        const palm = a.palm ? V(a.palm) : r.palm0.clone().applyQuaternion(qf)
        const qt = align(r.fo0, perp(r.palm0, r.fo0), df, perp(palm, df)) // forearm turned to carry the palm
        set[B['upperarm01.' + s]] = qu; set[B['upperarm02.' + s]] = qu
        set[B['lowerarm01.' + s]] = qf.clone().slerp(qt, 0.15)
        set[B['lowerarm02.' + s]] = qf.clone().slerp(qt, 0.6)
        set[B['wrist.' + s]] = align(r.hd0, r.palm0, dh, palm)
      }
      const l = spec.legs?.[s]
      if (l) {
        const hp = pos[B['upperleg01.' + s]], ank = V(l.ankle)
        const pole = V(l.pole ?? [0, 0, 1])
        const kn = ik(hp, ank, TH, SHN, pole)
        const dt = dir(hp, kn), ds = dir(kn, ank)
        const qa = align(r.legUp0, r.knee0, dt, pole)
        const hinge = new THREE.Vector3().crossVectors(perp(pole, dt), dt).normalize()
        const qs = align(r.shin0, r.kHinge0, ds, hinge)
        set[B['upperleg01.' + s]] = qa; set[B['upperleg02.' + s]] = qa
        set[B['lowerleg01.' + s]] = qs; set[B['lowerleg02.' + s]] = qs
        const ft = l.foot ?? {}
        const front = V(ft.front ?? [s === 'L' ? 0.12 : -0.12, 0, 1]), up = V(ft.up ?? [0, 1, 0])
        set[B['foot.' + s]] = align(r.foot0, new THREE.Vector3(0, 1, 0), front, up)
      }
    }
    fk(NB - 1)
    bones.forEach((b, i) => {
      const p = b.parent
      f.bones[i].quaternion.copy(p >= 0 ? body[p].clone().invert().multiply(body[i]) : body[i])
    })
    f.holder.position.copy(V(spec.root ?? [0, 9.3, 0]).sub(head[0]))
    f.holder.updateMatrixWorld(true)
  }

  /** World frame of a hand after pose(): grip centre, along the fingers, palm normal, and across the knuckles. */
  function hand(f, s) {
    const w = B['wrist.' + s], q = f.body[w]
    const along = rest[s].hd0.clone().applyQuaternion(q), palm = rest[s].palm0.clone().applyQuaternion(q)
    const p = f.pos[w].clone().add(along.clone().multiplyScalar(HAND)).add(palm.clone().multiplyScalar(0.12))
    return { p, along, palm, across: new THREE.Vector3().crossVectors(along, palm).normalize() }
  }
  /** World position of a joint: 'sh' | 'elbow' | 'hand' | 'hip' | 'knee' | 'ankle' on a side. */
  const JOINT = { sh: 'upperarm01', elbow: 'lowerarm01', hand: 'wrist', hip: 'upperleg01', knee: 'lowerleg01', ankle: 'foot' }
  const joint = (f, j, s) => f.pos[B[JOINT[j] + '.' + s]].clone()

  return { nv, region, colours, paint, figure, pose, hand, joint, B, NB, rest, len: { UA: UA.L, FA: FA.L + HAND, TH, SHN } }
}
