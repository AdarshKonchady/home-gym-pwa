import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { patchSettings } from '../db'
import { exercise } from '../domain/exercises'
import { CARE_PHASES, careDaysFor, careRoutine, day, scheduleWeek, tricepsLoad, WEEK_LABELS } from '../domain/program'
import type { CarePhase, Settings } from '../domain/types'
import { goBack } from '../lib/router'
import { carePhaseSuggestion, painLog } from '../session'
import { LinkRow, SubHeader } from './Setup'

const SHORT: Record<string, string> = { 'upper-a': 'UA', 'lower-a': 'LA', 'upper-b': 'UB', 'lower-b': 'LB' }
const LONG_DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/** /care — the triceps-care phases, what each does, and a nudge when it's time to move on. */
export function CareScreen({ settings }: { settings: Settings }) {
  const back = () => goBack('/')
  const log = useLiveQuery(painLog, []) ?? []
  const tip = carePhaseSuggestion(settings.carePhase, settings.carePhaseSince, log)
  const pick = (p: CarePhase) => p !== settings.carePhase && void patchSettings({ carePhase: p, carePhaseSince: Date.now() })
  const recent = log.filter((e) => e.dayId === 'care-triceps').slice(-5).reverse()
  const since = settings.carePhaseSince ? Math.floor((Date.now() - settings.carePhaseSince) / 86400000) : null
  return (
    <main className="screen flow">
      <SubHeader title="Triceps care" onBack={back} />
      <div>
        <div className="eyebrow">For rollover shots without elbow pain</div>
        <h1 style={{ fontSize: '1.875rem' }}>Care phases</h1>
      </div>
      {!settings.care && (
        <div className="card between" style={{ gap: 12 }}>
          <span className="small">Triceps care is off. Turn it on to add the routine to Today and swap dips and skull crushers for gentler moves.</span>
          <button className="btn accent-outline" style={{ minHeight: 40, flexShrink: 0 }} onClick={() => void patchSettings({ care: true, carePhaseSince: settings.carePhaseSince ?? Date.now() })}>Turn on</button>
        </div>
      )}
      {tip && settings.care && (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8, borderColor: 'color-mix(in srgb, var(--accent) 45%, transparent)' }} role="status">
          <div style={{ fontWeight: 600 }}>Ready for {CARE_PHASES.find((p) => p.id === tip.to)!.name}?</div>
          <div className="small muted">{tip.why}</div>
          <button className="btn accent-outline" onClick={() => pick(tip.to)}>Move to {CARE_PHASES.find((p) => p.id === tip.to)!.name}</button>
        </div>
      )}
      <div role="radiogroup" aria-label="Care phase" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {CARE_PHASES.map((p, i) => {
          const on = settings.carePhase === p.id
          return (
            <button key={p.id} role="radio" aria-checked={on} className="card" onClick={() => pick(p.id)}
              style={{ textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 4, border: on ? '2px solid var(--accent)' : undefined, background: on ? 'color-mix(in srgb, var(--accent) 8%, transparent)' : undefined }}>
              <span className="between"><strong>{i + 1}. {p.name}</strong><span className="small muted">{p.perWeek}× a week{on && since != null ? ` · ${since === 0 ? 'started today' : `${since} ${since === 1 ? 'day' : 'days'} in`}` : ''}</span></span>
              <span className="small muted">{p.what}</span>
            </button>
          )
        })}
      </div>
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <h2>This phase's routine</h2>
        {careRoutine(settings.carePhase).map((s) => (
          <div key={s.exerciseId} className="between small"><span>{exercise(s.exerciseId).name}</span><span className="muted">{s.sets} × {s.repMin === s.repMax ? s.repMin : `${s.repMin}–${s.repMax}`}{exercise(s.exerciseId).hold ? ' s' : ''}</span></div>
        ))}
      </div>
      {recent.length > 0 && (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <h2>Recent pain</h2>
          {recent.map((e) => (
            <div key={`${e.at}-${e.when}`} className="between small">
              <span>{new Date(e.at).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })} · {e.when === 'morning' ? 'next morning' : 'after care'}</span>
              <span style={{ color: e.pain >= 6 ? 'var(--danger)' : e.pain >= 4 ? 'var(--rest)' : 'var(--accent)', fontWeight: 600 }}>{e.pain}/10</span>
            </div>
          ))}
        </div>
      )}
      <div className="card"><LinkRow to="/program/days" sub={settings.foosballDays.length ? settings.foosballDays.map((d) => LONG_DAY[d]).join(', ') : 'None set'}>Foosball nights</LinkRow></div>
      <div className="small muted">0–3 pain: keep progressing. 4–5: weights hold. 6 or more: one step lighter. General training guidance, not medical advice; if pain stays at 6 or above, see a physio.</div>
    </main>
  )
}

/** /program/days — pick the four training days and the foosball nights; the week is planned around them. */
export function TrainingDays({ settings }: { settings: Settings }) {
  const back = () => goBack('/program')
  const [train, setTrain] = useState<number[]>(settings.trainDays)
  const [touched, setTouched] = useState(false)
  const foos = settings.foosballDays
  useEffect(() => { setTrain(settings.trainDays) }, [settings.trainDays])
  const toggleTrain = (d: number) => {
    const next = train.includes(d) ? train.filter((x) => x !== d) : [...train, d]
    setTrain(next)
    setTouched(true)
    if (next.length === 4) void patchSettings({ trainDays: next })
  }
  const toggleFoos = (d: number) => void patchSettings({ foosballDays: foos.includes(d) ? foos.filter((x) => x !== d) : [...foos, d] })
  const valid = train.length === 4
  const week = scheduleWeek(valid ? train : settings.trainDays, foos)
  const care = settings.care ? careDaysFor(valid ? train : settings.trainDays, foos, CARE_PHASES.find((p) => p.id === settings.carePhase)!.perWeek) : []
  const heavy = Object.entries(week).filter(([, id]) => id).sort((a, b) => tricepsLoad(day(b[1]!)) - tricepsLoad(day(a[1]!)))[0]
  return (
    <main className="screen">
      <SubHeader title="Your week" onBack={back} />
      <h1 style={{ fontSize: '1.875rem' }}>Training days</h1>
      <div className="small muted">Pick four days. The app places Upper A, Lower A, Upper B and Lower B on them.</div>
      <div role="group" aria-label="Training days" style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 4 }}>
        {WEEK_LABELS.map(([d, label]) => {
          const on = train.includes(d)
          return (
            <button key={d} aria-pressed={on} aria-label={`${LONG_DAY[d]}${on ? `, ${day(week[d] ?? 'upper-a').name}` : ', rest'}`} onClick={() => toggleTrain(d)}
              style={{ minHeight: 64, borderRadius: 10, border: on ? '2px solid var(--accent)' : '1px solid var(--line)', background: on ? 'color-mix(in srgb, var(--accent) 12%, transparent)' : 'var(--card)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, padding: 0 }}>
              <span className="small" style={{ color: 'var(--muted)' }}>{label}</span>
              <span style={{ fontWeight: 700, fontSize: '0.9375rem', color: on ? 'var(--accent)' : 'var(--faint)' }}>{on && valid ? SHORT[week[d] ?? ''] ?? '' : on ? '✓' : care.includes(d) ? 'care' : '—'}</span>
            </button>
          )
        })}
      </div>
      <div className="small" role="status" style={{ color: valid ? 'var(--muted)' : 'var(--rest)' }}>{valid ? (touched ? 'Saved.' : '') : `Pick ${4 - train.length > 0 ? `${4 - train.length} more` : `${train.length - 4} fewer`} — the program has four sessions a week.`}</div>

      <h2 style={{ marginTop: 6 }}>Foosball nights</h2>
      <div role="group" aria-label="Foosball nights" style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 4 }}>
        {WEEK_LABELS.map(([d, label]) => {
          const on = foos.includes(d)
          return (
            <button key={d} aria-pressed={on} aria-label={`${LONG_DAY[d]} foosball`} onClick={() => toggleFoos(d)}
              style={{ minHeight: 48, borderRadius: 10, border: on ? '2px solid var(--info)' : '1px solid var(--line)', background: on ? 'color-mix(in srgb, var(--info) 12%, transparent)' : 'var(--card)', fontWeight: 600, fontSize: '0.9375rem', color: on ? 'var(--info)' : 'var(--muted)' }}>{label}</button>
          )
        })}
      </div>
      {valid && heavy && (
        <div className="card small" style={{ fontSize: '0.9375rem' }}>
          {foos.length
            ? `${day(heavy[1]!).name}, your hardest day on the triceps, is on ${LONG_DAY[Number(heavy[0])]}, kept off foosball nights and the day before them where possible.`
            : `${day(heavy[1]!).name} is your hardest day on the triceps. Add foosball nights and it's kept away from them.`}
          {settings.care && care.length > 0 ? ` Care sessions suit ${care.map((d) => LONG_DAY[d]).join(', ')}.` : ''}
          {foos.length > 0 && settings.care ? ' Today shows the 5-minute pre-foosball warm-up on game nights.' : ''}
        </div>
      )}
      <button className="btn primary" onClick={back} disabled={!valid}>Done</button>
    </main>
  )
}
