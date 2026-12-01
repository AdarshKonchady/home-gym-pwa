// The app's entry point to the 3D figure. One WebGL renderer draws every view in turn and copies the
// picture into each view's own 2D canvas, so any number of demos share one GPU context.
import * as THREE from './three.module.min.js'
import { makeBody } from './core.js'
import { makeView, boundsOf, fitCamera } from './scene.js'
import { POSES } from './poses.js'

let ready = null
let body = null, renderer = null

/** Load the body and start WebGL. Rejects when the device has no WebGL, so the app keeps its 2D figure. */
export function start() {
  ready ??= (async () => {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true }) ?? canvas.getContext('webgl', { alpha: true, antialias: true })
    if (!gl) throw new Error('no WebGL')
    renderer = new THREE.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true })
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.setClearColor(0x000000, 0)
    const res = await fetch(new URL('./body.json', import.meta.url))
    if (!res.ok) throw new Error('body ' + res.status)
    body = makeBody(await res.json())
    return true
  })()
  return ready
}

export const has = (key) => key in POSES

function lights(cam) {
  cam.add(new THREE.HemisphereLight('#e6edf7', '#3a4350', 0.9))
  const key = new THREE.DirectionalLight('#ffffff', 2.6); key.position.set(6, 8, 4); cam.add(key); key.target.position.set(0, 0, -10); cam.add(key.target)
  const rim = new THREE.DirectionalLight('#9ecbff', 1.6); rim.position.set(-8, 5, -12); cam.add(rim); rim.target.position.set(0, 0, -10); cam.add(rim.target)
  const fill = new THREE.DirectionalLight('#ffe2c8', 0.5); fill.position.set(-6, -3, 2); cam.add(fill); fill.target.position.set(0, 0, -10); cam.add(fill.target)
}

/**
 * A view of one exercise. `ex` gives { id, load, perSide } so the props match the exercise; `shade` maps
 * muscles to work, help or rest. draw(canvas, u, effort) paints it into a 2D canvas at that canvas's size.
 */
export function view(key, { ex = {}, shade = {}, crop = false } = {}) {
  if (!body) throw new Error('start() first')
  const v = makeView(body, key, ex)
  const scene = new THREE.Scene()
  scene.add(v.group)
  const cam = new THREE.PerspectiveCamera(crop ? 30 : 34, 1, 0.5, 400)
  lights(cam)
  scene.add(cam)
  let pts = null, aspect = 0, lastEffort = -1
  const fit = (a) => {
    pts ??= boundsOf(v, body)
    const vw = v.view ?? {}
    fitCamera(cam, pts, vw.az ?? 40, vw.el ?? 10, a, crop ? 0.03 : 0.07)
    aspect = a
  }
  return {
    /** Draw point u of the rep into `canvas` (sized by its CSS box and the screen's pixel ratio). */
    draw(canvas, u, effort = 0.8) {
      const w = canvas.clientWidth, h = canvas.clientHeight
      if (!w || !h) return false
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const W = Math.round(w * dpr), H = Math.round(h * dpr)
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H }
      if (Math.abs(aspect - w / h) > 1e-3) fit(w / h)
      v.update(u)
      const e = Math.round(effort * 20) / 20
      if (e !== lastEffort) { body.paint(v.fig, shade, e); lastEffort = e }
      if (renderer.domElement.width !== W || renderer.domElement.height !== H) renderer.setSize(W, H, false)
      renderer.render(scene, cam)
      const c = canvas.getContext('2d')
      c.clearRect(0, 0, W, H)
      c.drawImage(renderer.domElement, 0, 0)
      return true
    },
    /** Where a joint ('sh', 'elbow', 'hand', 'hip', 'knee', 'ankle') of side 'L' or 'R' falls, as fractions of the canvas. */
    where(j, s) {
      const p = v.joint(j, s).clone().project(cam)
      return { x: (p.x + 1) / 2, y: (1 - p.y) / 2, z: p.z }
    },
    /** The side the figure works with when it uses one arm or leg. */
    side: v.def.one ?? (v.hold.hands.length === 1 ? v.hold.hands[0] : null),
    dispose() {
      scene.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.() })
    },
  }
}
