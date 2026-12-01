import { useState } from 'react'
import { exercise } from '../domain/exercises'
import { day } from '../domain/program'
import { planSets } from '../domain/timefit'
import type { Settings } from '../domain/types'
import { fmtClock } from '../lib/device'
import { IconClose } from './Icons'
import { goBack } from '../lib/router'
import { describeFit, setTodaysMinutes, todaysDay, todaysMinutes, usePlan, useToday } from './plan'

const tagClass: Record<string, string> = { Kept: '', Trimmed: 'trimmed', Superset: 'superset', Moved: 'moved', Added: 'added', 'Longer rest': 'longer', 'Two legs': 'superset' }
const PRESETS = [20, 25, 30, 45, 60]

export function TimePicker({ settings }: { settings: Settings }) {
  const onClose = () => goBack('/')
  const dayId = useToday(settings)?.dayId ?? todaysDay(settings).dayId
  const [min, setMin] = useState(() => todaysMinutes(settings.defaultMinutes))
  const plan = usePlan(dayId, min, settings)
  const rows = describeFit(plan, settings)
  const clamp = (m: number) => setMin(Math.max(20, Math.min(120, m)))
  const used = Math.round(plan.estimatedSec / 60)

  return (
    <main className="screen">
      <div className="between">
        <button className="btn icon" onClick={onClose} aria-label="Close"><IconClose /></button>
        <div style={{ fontSize: '1rem', fontWeight: 600 }}>{day(dayId).name}</div>
        <div style={{ width: 44 }} />
      </div>
      <h1 style={{ fontSize: '1.875rem' }}>How long today?</h1>

      <div className="row">
        <div className="card good" style={{ flex: 1, textAlign: 'center', fontWeight: 600, fontSize: '1rem' }}>Muscle growth</div>
        <div className="card dashed muted" style={{ flex: 1, textAlign: 'center', fontSize: '0.9375rem' }}>Cardio · later</div>
      </div>

      <div className="card">
        <div className="between">
          <button className="btn icon" style={{ background: 'var(--card-2)' }} onClick={() => clamp(min - 5)} aria-label="5 minutes less">−</button>
          <div className="big-num" style={{ fontSize: '2.75rem' }}>{min}<span style={{ fontSize: '1.25rem', color: 'var(--muted)', fontWeight: 600 }}> min</span></div>
          <button className="btn icon" style={{ background: 'var(--card-2)' }} onClick={() => clamp(min + 5)} aria-label="5 minutes more">+</button>
        </div>
        <div className="presets" role="group" aria-label="Quick lengths">
          {PRESETS.map((p) => (
            <button key={p} className={`chip preset${p === min ? ' on' : ''}`} aria-pressed={p === min} onClick={() => clamp(p)}>{p}</button>
          ))}
        </div>
        <input type="range" min={20} max={120} step={5} value={min} onChange={(e) => clamp(Number(e.target.value))} aria-label="Session length in minutes" style={{ marginTop: 12 }} />
        <div className="between small muted"><span>20</span><span>70</span><span>120</span></div>
      </div>

      <div className="between">
        <h2>{planSets(plan)} sets · fits in ~{used} min</h2>
      </div>
      {plan.spareMinutes > 0 && <div className="small" style={{ color: 'var(--rest)' }}>This day tops out at ~{used} min. More sets would be junk volume, so use the spare {plan.spareMinutes} min for a cool-down or mobility.</div>}
      {plan.tooShort && <div className="small" style={{ color: 'var(--rest)' }}>Shortest version is ~{used} min.</div>}

      <div className="scroll" style={{ gap: 4 }}>
        {rows.map((r) => (
          <div key={r.slot.exerciseId} className="card tight between">
            <div>
              <div style={{ fontSize: '1rem', fontWeight: 600, color: r.moved ? 'var(--faint)' : undefined }}>{exercise(r.slot.exerciseId).name}</div>
              <div className="small muted" style={{ marginTop: 2 }}>{r.moved ? 'comes first in your next workout of this kind' : `${r.slot.sets} × ${r.slot.repMin}–${r.slot.repMax} · ${fmtClock(r.slot.restSec)} rest`}</div>
              {r.from && <div className="small muted" style={{ marginTop: 2 }}>Two-legged today instead of {exercise(r.from).name}, so it takes half the time</div>}
            </div>
            <span className={`tag ${tagClass[r.tag]}`}>{r.tag}</span>
          </div>
        ))}
      </div>

      <button className="btn primary" onClick={() => { setTodaysMinutes(min); onClose() }}>Update workout</button>
    </main>
  )
}
