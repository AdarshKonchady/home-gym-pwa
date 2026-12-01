// Loads the 3D figure (public/fig, about 430 KB the first time) only when a demo is on screen. Any failure,
// such as no WebGL, leaves the app on its 2D figures.
import type { Watch } from '../domain/types'

export interface FigView {
  /** False when the canvas has no size yet. */
  draw(canvas: HTMLCanvasElement, u: number, effort?: number): boolean
  where(j: NonNullable<Watch['joint']>, s: 'L' | 'R'): { x: number; y: number; z: number }
  side: 'L' | 'R' | null
  dispose(): void
}
export interface FigStage {
  start(): Promise<boolean>
  has(key: string): boolean
  view(key: string, opts: { ex?: { id?: string; load?: string; perSide?: boolean }; shade?: Partial<Record<string, string>>; crop?: boolean }): FigView
}

let loading: Promise<FigStage | null> | null = null
let stage: FigStage | null = null

/** The 3D stage once it has loaded, or null while loading and when it can't run here. */
export const figStage = () => stage

export function loadFig(): Promise<FigStage | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return Promise.resolve(null)
  loading ??= import(/* @vite-ignore */ `${import.meta.env.BASE_URL}fig/stage.js`)
    .then(async (m: FigStage) => {
      await m.start()
      stage = m
      return m
    })
    .catch((e) => {
      console.warn('3D figure unavailable, using 2D', e)
      return null
    })
  return loading
}

// Still frames for thumbnails are drawn one at a time, between other work, so a long list doesn't stall the page.
let queue: Promise<void> = Promise.resolve()
const idle = () => new Promise<void>((r) => ('requestIdleCallback' in window ? window.requestIdleCallback(() => r(), { timeout: 300 }) : setTimeout(r, 16)))
export function drawLater(job: () => void) {
  queue = queue.then(idle).then(job).catch((e) => console.warn(e))
}
