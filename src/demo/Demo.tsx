import { useEffect, useState } from 'react'
import type { DemoKey } from '../domain/types'
import { demoFrame } from './poses'

const LOOP_MS = 2800

/** Looping animated figure. `still` renders one frame (for thumbnails). */
export function Demo({ demo, still, label, crop }: { demo: DemoKey; still?: number; label: string; crop?: boolean }) {
  const [u, setU] = useState(still ?? 0)
  useEffect(() => {
    if (still != null) return
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    let raf = 0
    const start = performance.now()
    const tick = (now: number) => {
      setU(((now - start) % LOOP_MS) / LOOP_MS)
      raf = requestAnimationFrame(tick)
    }
    if (reduce) {
      // slower loop when the user prefers less motion
      const id = setInterval(() => setU((x) => (x + 0.02) % 1), 120)
      return () => clearInterval(id)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [still, demo])
  return (
    <svg viewBox={crop ? '110 20 260 280' : '0 0 480 320'} role="img" aria-label={label}>
      <rect x="0" y="0" width="480" height="320" fill="#1b222c" />
      {demoFrame(demo, u)}
    </svg>
  )
}
