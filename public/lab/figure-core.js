// Figure logic shared by the test page and its Node check: body regions, skinning, poses, props.
import * as THREE from 'three'

export function makeBody(data) {
  const NB = data.bones.length
  const B = Object.fromEntries(data.bones.map((b, i) => [b.name, i]))
  const V3 = (a) => new THREE.Vector3(a[0], a[1], a[2])

  // ---- muscle regions from the rest pose: dominant bone, surface normal and height
  const geo0 = new THREE.BufferGeometry()
  geo0.setAttribute('position', new THREE.Float32BufferAttribute(data.pos, 3))
  geo0.setIndex(data.idx)
  geo0.computeVertexNormals()
  const P = geo0.attributes.position, N = geo0.attributes.normal
  const nv = P.count
  const region = new Array(nv)
  const head = (n) => data.bones[B[n]].head
  const yChestTop = head('neck01')[1] - 0.3, yChestBot = head('spine02')[1] + 0.15
  const yWaist = head('spine04')[1] + 0.2, yCrotch = head('upperleg02.L')[1] - 0.9
  const SHX = head('shoulder01.L')[0]
  for (let i = 0; i < nv; i++) {
    const bn = data.bones[data.si[i * 4]].name
    const x = P.getX(i), y = P.getY(i), nz = N.getZ(i), nx = N.getX(i)
    const ax = Math.abs(x)
    let r = 'skin'
    if (bn.startsWith('shoulder01') || (bn.startsWith('upperarm01') && y > head('upperarm01.L')[1] - 0.55)) r = nz < -0.35 ? 'reardelts' : 'shoulders'
    else if (bn.startsWith('upperarm')) r = nz > 0.05 || (nz > -0.25 && Math.sign(nx) !== Math.sign(x)) ? 'biceps' : 'triceps'
    else if (bn.startsWith('lowerarm') || bn.startsWith('wrist')) r = 'forearms'
    else if (bn.startsWith('upperleg') && y < yCrotch) r = nz > -0.15 ? 'quads' : 'hamstrings'
    else if (bn.startsWith('lowerleg')) r = nz < -0.1 && y > head('lowerleg02.L')[1] - 0.6 ? 'calves' : 'skin'
    else if (bn.startsWith('neck') || bn === 'head' || bn.startsWith('foot')) r = 'skin'
    else {
      // torso and hips
      if (y < yWaist) r = nz < -0.05 ? 'glutes' : 'trunks'
      else if (nz > 0.12 && ax < SHX + 0.35 && y > yChestBot + 0.3 * (ax / SHX) && y < yChestTop - 0.45 * (ax / SHX) ** 1.5) r = 'chest'
      else if (nz > 0.2 && y <= yChestBot) r = 'abs'
      else if (nz < -0.1 || Math.abs(nx) > 0.75) r = 'back'
    }
    if (r === 'glutes' && y < yCrotch - 0.2) r = 'hamstrings'
    region[i] = r
  }

  // mesh edges, for softening the colour borders
  const ix = data.idx, E = new Uint32Array(ix.length * 2), deg = new Float32Array(nv)
  for (let t = 0; t < ix.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const a = ix[t + k], b = ix[t + (k + 1) % 3], o = (t + k) * 2
      E[o] = a; E[o + 1] = b; deg[a]++; deg[b]++
    }
  }

  const BASE = new THREE.Color('#bcc3cb'), TRUNK = new THREE.Color('#2f6fd0'), ACC = new THREE.Color('#a6e22e')
  const cache = new Map()
  // Vertex colours (linear RGB) for a shade map like { chest: 'work', shoulders: 'help' }.
  function colours(shade, effort) {
    const key = JSON.stringify(shade) + effort
    if (cache.has(key)) return cache.get(key)
    let col = new Float32Array(nv * 3)
    const c = new THREE.Color()
    for (let i = 0; i < nv; i++) {
      const r = region[i]
      const s = shade[r] ?? (r === 'reardelts' && shade.shoulders ? 'help' : null)
      c.copy(r === 'trunks' || (r === 'glutes' && !shade.glutes) ? TRUNK : BASE)
      if (s === 'work') c.lerp(ACC, 0.6 + 0.4 * effort)
      else if (s === 'help') c.lerp(ACC, 0.35)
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
    cache.set(key, col)
    return col
  }
  function paint(geo, shade, effort) {
    geo.attributes.color.array.set(colours(shade, effort))
    geo.attributes.color.needsUpdate = true
  }

  // ---- a skinned figure: holder (placement) > mesh (yaw) > bones
  function figure(material) {
    const geo = geo0.clone()
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(data.si, 4))
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(data.sw, 4))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(nv * 3), 3))
    const bones = data.bones.map((b) => { const o = new THREE.Bone(); o.name = b.name; return o })
    data.bones.forEach((b, i) => {
      const p = V3(b.head)
      if (b.parent >= 0) { p.sub(V3(data.bones[b.parent].head)); bones[b.parent].add(bones[i]) }
      bones[i].position.copy(p)
    })
    const mesh = new THREE.SkinnedMesh(geo, material)
    mesh.add(bones[0])
    mesh.bind(new THREE.Skeleton(bones))
    const holder = new THREE.Group()
    holder.add(mesh)
    // dark outline: the same skinned body drawn inside out, pushed out along its normals
    const line = new THREE.MeshBasicMaterial({ color: '#10151c', side: THREE.BackSide })
    line.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <skinning_vertex>', '#include <skinning_vertex>\n  transformed += normalize(objectNormal) * 0.05;') }
    const edge = new THREE.SkinnedMesh(geo, line)
    mesh.add(edge)
    edge.bind(mesh.skeleton, mesh.bindMatrix)
    return { geo, bones, mesh, holder }
  }

  // Point bones along body-space directions. dirs: { boneName: [x,y,z] }; others follow their parent.
  const rest = data.bones.map((b) => V3(b.tail).sub(V3(b.head)).normalize())
  const FOOT = rest[B['foot.L']].toArray()
  function pose(f, dirs) {
    both(dirs, 'foot', FOOT) // feet stay flat
    const body = []
    data.bones.forEach((b, i) => {
      const pq = b.parent >= 0 ? body[b.parent] : new THREE.Quaternion()
      const d = dirs[b.name]
      body[i] = d ? new THREE.Quaternion().setFromUnitVectors(rest[i], new THREE.Vector3(...d).normalize()) : pq.clone()
      f.bones[i].quaternion.copy(pq.clone().invert().multiply(body[i]))
    })
    f.holder.updateMatrixWorld(true)
  }
  // World position of a hand's centre (just past the wrist joint).
  function hand(f, side) {
    const i = B['wrist.' + side], bone = f.bones[i]
    const q = bone.getWorldQuaternion(new THREE.Quaternion())
    return bone.getWorldPosition(new THREE.Vector3()).add(rest[i].clone().applyQuaternion(q).multiplyScalar(0.75))
  }
  const boneWorld = (f, name) => f.bones[B[name]].getWorldPosition(new THREE.Vector3())

  return { nv, region, colours, paint, figure, pose, hand, boneWorld, B, NB }
}

export const both = (o, name, d) => { o[name + '.L'] = d; o[name + '.R'] = [-d[0], d[1], d[2]]; return o }
export const arm = (o, up, fore) => { for (const n of ['upperarm01', 'upperarm02']) both(o, n, up); for (const n of ['lowerarm01', 'lowerarm02', 'wrist']) both(o, n, fore); return o }
export const leg = (o, thigh, shin) => { for (const n of ['upperleg01', 'upperleg02']) both(o, n, thigh); for (const n of ['lowerleg01', 'lowerleg02']) both(o, n, shin); return o }
export const lerpA = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)
export const ease = (x) => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, x)))
export const SPINE = [0, 0.937, -0.349] // spine05's rest direction in body.json
export const HANG = () => arm({}, [0.42, -1, -0.05], [0.42, -1, 0.15])

// Muscle-group cards: [name, shade, yaw, camera height, distance, sideways offset]
export const GROUPS = [
  ['Chest', { chest: 'work', shoulders: 'help' }, 0.35, 5.2, 4.2, 2.8],
  ['Back', { back: 'work', reardelts: 'help' }, Math.PI + 0.35, 4.2, 4.6, 3.4],
  ['Legs', { quads: 'work', hamstrings: 'work', calves: 'help' }, 0.55, -2.4, 5.2, 3.4],
  ['Glutes', { glutes: 'work', hamstrings: 'help' }, Math.PI + 0.5, -0.4, 3.6, 2.8],
  ['Shoulders', { shoulders: 'work', triceps: 'help' }, 0.9, 5.0, 3.4, 2.6],
]

// Exercises. u: 0 = top of the rep, 1 = bottom. props: what the figure holds, placed each frame.
export const EX = [
  {
    name: 'Dumbbell curl', shade: { biceps: 'work', forearms: 'help' }, yaw: -0.45, props: 'dumbbells',
    pose(u) {
      const a = (1 - u) * 2.35 + 0.08
      return arm({}, [0.12, -1, 0.04], [0.1 * (1 - u) + 0.12 * u, -Math.cos(a), Math.sin(a)])
    },
    cam: [18, 2, 26], look: [0, 0, 0], floor: -8.2,
  },
  {
    name: 'Dumbbell bench press', shade: { chest: 'work', triceps: 'help', shoulders: 'help' }, yaw: 0, props: 'dumbbells', lying: true,
    pose(u) {
      const up = lerpA([0.2, 0, 1], [0.8, -0.4, -0.4], u)
      return leg(arm({}, up, [0.05, 0, 1]), [0.3, -1, 0.1], [0.05, -0.1, -1])
    },
    cam: [19, 14, 18], look: [0, 3.2, -1.5], floor: -0.2,
  },
  {
    name: 'Goblet squat', shade: { quads: 'work', glutes: 'work', hamstrings: 'help', abs: 'help' }, yaw: -0.6, props: 'bell', pinFeet: true,
    pose(u) {
      const k = ease(u)
      const o = leg({}, lerpA([0.12, -1, 0.02], [0.4, -0.35, 1], k), lerpA([0.08, -1, -0.02], [0.1, -1, -0.5], k))
      o['spine05'] = lerpA(SPINE, [0, 1, 0.3], k) // from its rest tilt to leaning forward
      return arm(o, [0.25, -0.9, 0.35], [-0.5, 0.55, 0.65])
    },
    cam: [19, 2, 28], look: [0, 0.2, 0], floor: -8.2,
  },
]
