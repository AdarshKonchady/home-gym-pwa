import { useEffect, useState } from 'react'
import { formatLoad } from '../domain/equipment'
import { exercise } from '../domain/exercises'
import type { Settings, Slot } from '../domain/types'
import { Demo, LOOP_MS } from '../demo/Demo'
import { watchOf } from '../demo/anatomy'
import { navigate } from '../lib/router'
import { IconClose } from './Icons'

export interface MoveItem {
  slot: Slot
  load?: number
  status?: 'done' | 'now' | 'next' | 'todo' | 'skipped'
  superset?: boolean
  onDoNext?: () => void
  /** Drop this exercise for today (asks first). */
  onSkip?: () => void
}

/** One clock drives every figure, so a grid of demos costs one animation frame loop. */
function useLoop(): number {
  const [u, setU] = useState(0)
  useEffect(() => {
    let raf = 0
    const start = performance.now()
    const tick = (now: number) => { setU(((now - start) % LOOP_MS) / LOOP_MS); raf = requestAnimationFrame(tick) }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])
  return u
}

const STATUS: Record<NonNullable<MoveItem['status']>, [string, string]> = {
  done: ['Done', 'tag'],
  now: ['Now', 'tag added'],
  next: ['Up next', 'tag superset'],
  todo: ['', ''],
  skipped: ['Skipped', 'tag moved'],
}

/** Every exercise in a session animating side by side. */
export function MovesGrid({ title, subtitle, items, settings, onClose, focus, onFocus, onUnfocus }: {
  title: string; subtitle?: string; items: MoveItem[]; settings: Settings; onClose: () => void
  /** Enlarged exercise (kept in the URL so the back button returns to the grid). */
  focus: number | null; onFocus: (i: number) => void; onUnfocus: () => void
}) {
  const u = useLoop()
  const [asking, setAsking] = useState<number | null>(null)
  const setFocus = (i: number | null) => (i == null ? onUnfocus() : onFocus(i))
  const f = focus != null && focus >= 0 && focus < items.length ? items[focus] : null
  const fx = f ? exercise(f.slot.exerciseId) : null

  return (
    <main className="screen" style={{ gap: 10 }}>
      <div className="between">
        <div style={{ minWidth: 0 }}>
          <h1 style={{ fontSize: '1.625rem' }}>{title}</h1>
          {subtitle && <div className="small muted" style={{ marginTop: 2 }}>{subtitle}</div>}
        </div>
        <button className="btn icon" onClick={onClose} aria-label="Close moves overview"><IconClose /></button>
      </div>

      {f && fx && (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <Demo demo={fx.demo} ex={fx} at={u} detail cueRow={false} label={`Animated demo: ${fx.name}`} />
          <div style={{ padding: '10px 14px 12px' }}>
            <div className="between"><h2>{fx.name}</h2><button className="btn ghost small" style={{ minHeight: 36 }} onClick={() => setFocus(null)}>Back to grid</button></div>
            <div className="small row" style={{ marginTop: 6, color: 'var(--text-2)', gap: 8 }}><span className="demo-ring" aria-hidden="true" />{watchOf(fx).cue}</div>
            <ul className="small muted" style={{ margin: '6px 0 0', paddingLeft: 18, lineHeight: 1.6 }}>
              {fx.cues.map((c) => <li key={c}>{c}</li>)}
            </ul>
            <button className="link-btn" style={{ minHeight: 44, padding: 0 }} onClick={() => navigate(`/moves/${encodeURIComponent(fx.id)}`)}>New to this move? Step by step ›</button>
          </div>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
        {items.map((it, i) => {
          const ex = exercise(it.slot.exerciseId)
          const [label, cls] = STATUS[it.status ?? 'todo']
          const phase = (u + i * 0.17) % 1
          return (
            <div key={`${ex.id}-${i}`} className="card" style={{ padding: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column', opacity: it.status === 'done' || it.status === 'skipped' ? 0.55 : 1, outline: focus === i ? '2px solid var(--accent)' : it.status === 'now' ? '2px solid color-mix(in srgb, var(--accent) 60%, transparent)' : undefined }}>
              <button onClick={() => (focus === i ? setFocus(null) : focus != null ? onFocus(i) : setFocus(i))} aria-label={`Show ${ex.name} larger`} style={{ padding: 0, border: 0, background: 'var(--demo-bg)', position: 'relative' }}>
                <Demo demo={ex.demo} ex={ex} at={phase} crop box="100 20 280 280" label="" />
                {label && <span className={cls} style={{ position: 'absolute', left: 6, top: 6 }}>{label}</span>}
                {it.superset && <span className="tag superset" style={{ position: 'absolute', right: 6, top: 6 }}>Superset</span>}
              </button>
              <div style={{ padding: '8px 10px 10px', display: 'flex', flexDirection: 'column', gap: 4, flex: 1 }}>
                <div style={{ fontSize: '0.9375rem', fontWeight: 600, lineHeight: 1.25 }}>{ex.name}</div>
                <div className="small muted">{it.slot.sets} × {it.slot.repMin === it.slot.repMax ? it.slot.repMin : `${it.slot.repMin}–${it.slot.repMax}`}{it.load != null ? ` · ${formatLoad(ex.load, settings, it.load)}` : ''}</div>
                {it.onDoNext && asking !== i && <button className="btn accent-outline" style={{ minHeight: 36, fontSize: '0.9375rem', marginTop: 'auto' }} onClick={it.onDoNext}>Do next</button>}
                {it.onSkip && (asking === i
                  ? <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 'auto' }}>
                      <div className="small">Skip it today?</div>
                      <div className="row" style={{ gap: 4 }}>
                        <button className="btn accent-outline" style={{ flex: 1, minHeight: 36, fontSize: '0.9375rem', padding: '0 6px' }} onClick={() => { setAsking(null); it.onSkip?.() }}>Skip</button>
                        <button className="btn" style={{ flex: 1, minHeight: 36, fontSize: '0.9375rem', padding: '0 6px' }} onClick={() => setAsking(null)}>Keep</button>
                      </div>
                    </div>
                  : <button className="btn ghost" style={{ minHeight: 36, fontSize: '0.9375rem', marginTop: it.onDoNext ? 0 : 'auto' }} onClick={() => setAsking(i)}>Skip today</button>)}
              </div>
            </div>
          )
        })}
      </div>
    </main>
  )
}
