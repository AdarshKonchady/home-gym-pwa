import { useEffect, useState } from 'react'
import type { DemoKey, Exercise } from '../domain/types'
import { GRIP_LABEL, gripOf, shades, tempoOf, watchOf } from './anatomy'
import { effort } from './geometry'
import { demoFrame } from './poses'
import { gripInset, withLook } from './render'

/** One loop is one rep at the app's 3-1-1 tempo; fast moves loop quicker. */
export const LOOP_MS = 5200
const FAST_LOOP_MS = 1800

export type DemoEx = Pick<Exercise, 'demo' | 'primary' | 'secondary'> & Partial<Pick<Exercise, 'grip' | 'watch' | 'fast'>>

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
export function Demo({ demo, ex, still, at, label, crop, detail }: { demo: DemoKey; ex?: DemoEx; still?: number; at?: number; label: string; crop?: boolean; detail?: boolean }) {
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
  const cue = detail && ex ? watchOf(ex).cue : null
  return (
    <>
      <svg viewBox={crop ? '110 20 260 292' : '0 0 480 320'} role="img" aria-label={label}>
        <rect x="0" y="0" width="480" height="320" fill="#1b222c" />
        {ex ? drawDemo({ ...ex, demo }, u, detail) : demoFrame(demo, u)}
      </svg>
      {cue && (
        <div className="demo-cue">
          <span className="demo-ring" aria-hidden="true" />
          <span style={{ flex: 1, minWidth: 0 }}>{cue}</span>
          <span className="muscle-key" aria-label="Bright green: working muscle. Faint green: helping.">
            <span><i style={{ background: 'var(--accent)' }} />working</span>
            <span><i style={{ background: 'rgba(200,242,90,0.4)' }} />helping</span>
          </span>
        </div>
      )}
    </>
  )
}
