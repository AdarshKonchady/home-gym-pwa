import { useEffect, useRef, useState } from 'react'
import type { DemoKey, Exercise } from '../domain/types'
import { GRIP_LABEL, gripOf, shades, tempoOf, watchOf } from './anatomy'
import { effort } from './geometry'
import { drawLater, figStage, loadFig, type FigStage, type FigView } from './fig3d'
import { demoFrame } from './poses'
import { gripInset, withLook } from './render'

/** One loop is one rep at the app's 3-1-1 tempo; fast moves loop quicker. */
export const LOOP_MS = 5200
const FAST_LOOP_MS = 1800

export type DemoEx = Pick<Exercise, 'demo' | 'primary' | 'secondary'> & Partial<Pick<Exercise, 'grip' | 'watch' | 'fast' | 'id' | 'load' | 'perSide'>>

/** The figure at point `u` of the rep: muscles shaded and the grip drawn; `detail` adds the joint ring and grip inset. */
export function drawDemo(ex: DemoEx, u: number, detail = false) {
  const grip = gripOf(ex)
  const look = { shade: shades(ex), effort: effort(u, ex.fast ? 'lift' : tempoOf(ex.demo)), grip, watch: detail ? watchOf(ex) : null }
  const fig = withLook(look, () => demoFrame(ex.demo, u))
  return detail && grip ? [...fig, ...gripInset(grip, GRIP_LABEL[grip])] : fig
}

/**
 * Looping animated figure. `still` renders one frame (for thumbnails); `at` hands the point in the rep to
 * an outside clock, so the figure moves with the workout screen's rep count instead of its own loop.
 */
export function Demo({ demo, ex, still, at, label, crop, detail, box: viewBox, cueRow = true }: {
  demo: DemoKey; ex?: DemoEx; still?: number; at?: number; label: string; crop?: boolean; detail?: boolean
  /** Override the 2D view box (the 3D camera frames the figure to whatever box this gives). */
  box?: string
  /** Show the watch cue under the figure in detail view. */
  cueRow?: boolean
}) {
  const [own, setU] = useState(still ?? 0)
  const driven = at != null
  const u = at ?? own
  const loop = ex?.fast ? FAST_LOOP_MS : LOOP_MS
  useEffect(() => {
    if (still != null || driven) return
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    let raf = 0
    const start = performance.now()
    const tick = (now: number) => {
      setU(((now - start) % loop) / loop)
      raf = requestAnimationFrame(tick)
    }
    if (reduce) {
      // slower loop when the user prefers less motion
      const id = setInterval(() => setU((x) => (x + 0.02) % 1), 160)
      return () => clearInterval(id)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [still, demo, loop, driven])
  // ---- the 3D figure, drawn into a canvas over the 2D one once it has loaded
  const [fig, setFig] = useState<FigStage | null>(figStage)
  const [broken, setBroken] = useState(false)
  const [shown, setShown] = useState(false)
  useEffect(() => {
    if (fig) return
    let live = true
    loadFig().then((s) => live && s && setFig(s))
    return () => { live = false }
  }, [fig])
  const use3d = !!fig && !broken && fig.has(demo)
  const canvas = useRef<HTMLCanvasElement>(null)
  const view = useRef<FigView | null>(null)
  const exKey = ex ? `${ex.id ?? ''}|${ex.load ?? ''}|${ex.perSide ?? ''}|${ex.primary.join()}|${ex.secondary.join()}` : ''
  const watch = detail && ex ? watchOf(ex) : null
  const tempo = ex?.fast ? 'lift' : tempoOf(demo)
  useEffect(() => { setShown(false) }, [demo, exKey, crop])
  // redraw when the box changes size (stills draw once otherwise)
  const [size, setSize] = useState(0)
  useEffect(() => {
    const c = canvas.current
    if (!use3d || !c || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => setSize((n) => n + 1))
    ro.observe(c)
    return () => ro.disconnect()
  }, [use3d])
  const paint = (v: FigView, at: number) => {
    const c = canvas.current
    if (!c) return
    if (!v.draw(c, at, ex ? effort(at, tempo) : 0.8)) return
    if (watch?.joint) {
      // blue ring on the joint to watch, on the side nearer the camera
      const p = v.where(watch.joint, v.side ?? 'L'), q = v.where(watch.joint, v.side === 'R' ? 'L' : 'R')
      const at2 = !v.side && q.z < p.z ? q : p
      const g = c.getContext('2d')!, r = Math.max(9, 0.045 * Math.min(c.width, c.height))
      g.lineWidth = Math.max(2, r * 0.17)
      g.strokeStyle = 'rgba(16,21,28,0.5)'; g.lineWidth *= 1.8
      g.beginPath(); g.arc(at2.x * c.width, at2.y * c.height, r, 0, 2 * Math.PI); g.stroke()
      g.strokeStyle = '#ffc933'; g.lineWidth /= 1.8
      g.beginPath(); g.arc(at2.x * c.width, at2.y * c.height, r, 0, 2 * Math.PI); g.stroke()
    }
    setShown(true)
  }
  const fail = (e: unknown) => { console.warn('3D figure failed, using 2D', e); setBroken(true) }
  // stills: build the view, draw one frame and let it go
  useEffect(() => {
    if (!use3d || still == null) return
    const at = still
    let live = true
    const job = () => {
      if (!live || !fig) return
      try { const v = fig.view(demo, { ex: ex ?? {}, shade: ex ? shades(ex) : {}, crop }); paint(v, at); v.dispose() } catch (e) { fail(e) }
    }
    drawLater(job)
    return () => { live = false }
  }, [use3d, demo, exKey, crop, still, size])
  // moving figures keep one view and redraw it each frame
  useEffect(() => {
    if (!use3d || still != null || !fig) return
    try { view.current = fig.view(demo, { ex: ex ?? {}, shade: ex ? shades(ex) : {}, crop }) } catch (e) { fail(e); return }
    return () => { view.current?.dispose(); view.current = null }
  }, [use3d, demo, exKey, crop, still])
  useEffect(() => {
    const v = view.current
    if (v) try { paint(v, u) } catch (e) { fail(e) }
  })
  const show3d = use3d && shown
  const grip = ex ? gripOf({ ...ex, demo }) : null
  const box = viewBox ?? (crop ? '110 20 260 292' : '0 0 480 320')
  const cue = cueRow ? watch?.cue ?? null : null
  return (
    <>
      <div className="fig3">
        <svg viewBox={box} role="img" aria-label={label}>
          <rect x="0" y="0" width="480" height="320" fill="#34456a" />
          {!show3d && (ex ? drawDemo({ ...ex, demo }, u, detail) : demoFrame(demo, u))}
        </svg>
        {use3d && <canvas ref={canvas} aria-hidden="true" style={{ visibility: show3d ? 'visible' : 'hidden' }} />}
        {show3d && detail && grip && <svg className="fig-over" viewBox={box} aria-hidden="true">{gripInset(grip, GRIP_LABEL[grip])}</svg>}
      </div>
      {cue && (
        <div className="demo-cue">
          <span className="demo-ring" aria-hidden="true" />
          <span style={{ flex: 1, minWidth: 0 }}>{cue}</span>
          <span className="muscle-key" aria-label="Bright pink: working muscle. Faint pink: helping.">
            <span><i style={{ background: 'var(--muscle)' }} />working</span>
            <span><i style={{ background: 'color-mix(in srgb, var(--muscle) 45%, transparent)' }} />helping</span>
          </span>
        </div>
      )}
    </>
  )
}
