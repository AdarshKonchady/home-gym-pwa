import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from '../db'
import { formatLoad } from '../domain/equipment'
import { ALL_EXERCISES, exercise } from '../domain/exercises'
import { day, WEEKLY_SET_TARGET } from '../domain/program'
import type { Muscle, Settings, SetLog } from '../domain/types'
import { e1rm } from '../session'

const MUSCLES: [Muscle, string][] = [['chest', 'Chest'], ['back', 'Back'], ['shoulders', 'Shoulders'], ['biceps', 'Biceps'], ['triceps', 'Triceps'], ['quads', 'Quads'], ['hamstrings', 'Hamstrings'], ['glutes', 'Glutes'], ['calves', 'Calves'], ['abs', 'Abs']]

function weekStart(d = new Date()) {
  const x = new Date(d)
  const dow = (x.getDay() + 6) % 7
  x.setHours(0, 0, 0, 0)
  x.setDate(x.getDate() - dow)
  return x.getTime()
}

function Chart({ points, unit }: { points: { at: number; v: number }[]; unit: string }) {
  if (points.length < 2) return <div className="small muted" style={{ padding: '24px 0', textAlign: 'center' }}>Log this lift twice to see a trend.</div>
  const W = 320, H = 120, pad = 10
  const vs = points.map((p) => p.v)
  const lo = Math.min(...vs), hi = Math.max(...vs)
  const x = (i: number) => pad + (i / (points.length - 1)) * (W - pad * 2)
  const y = (v: number) => H - 18 - ((v - lo) / (hi - lo || 1)) * (H - 36)
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i)} ${y(p.v)}`).join(' ')
  const last = points[points.length - 1]
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Estimated max from ${lo.toFixed(0)} to ${last.v.toFixed(0)} ${unit}`} style={{ width: '100%', display: 'block', marginTop: 8 }}>
      {[0.25, 0.5, 0.75].map((f) => <line key={f} x1={0} x2={W} y1={H * f} y2={H * f} stroke="#222933" />)}
      <path d={d} fill="none" stroke="var(--accent)" strokeWidth={2.5} strokeLinejoin="round" />
      {points.map((p, i) => <circle key={i} cx={x(i)} cy={y(p.v)} r={i === points.length - 1 ? 5 : 3.5} fill="var(--accent)" />)}
      <text x={W - pad} y={14} textAnchor="end" fontSize={12} fontWeight={600} fill="var(--text)">{last.v.toFixed(1)} {unit}</text>
      <text x={pad} y={H - 2} fontSize={10.5} fill="var(--muted)">{lo.toFixed(1)}</text>
    </svg>
  )
}

export function Progress({ settings }: { settings: Settings }) {
  const sets = useLiveQuery(() => db.sets.toArray(), []) ?? []
  const sessions = useLiveQuery(() => db.sessions.orderBy('startedAt').reverse().limit(12).toArray(), []) ?? []
  const logged = [...new Set(sets.map((s) => s.exerciseId))]
  const [pick, setPick] = useState<string>('')
  const chosen = pick || logged[0] || 'db-bench'
  const ex = exercise(chosen)

  const since = weekStart()
  const weekSets = sets.filter((s) => s.at >= since)
  const counts = Object.fromEntries(MUSCLES.map(([m]) => [m, 0])) as Record<Muscle, number>
  for (const s of weekSets) for (const m of exercise(s.exerciseId).primary) counts[m]++

  const bySession = new Map<number, SetLog[]>()
  for (const s of sets.filter((x) => x.exerciseId === chosen)) bySession.set(s.sessionId, [...(bySession.get(s.sessionId) ?? []), s])
  const points = [...bySession.values()].map((ls) => ({ at: ls[0].at, v: Math.max(...ls.map((l) => e1rm(ex.load === 'bodyweight' ? 1 : l.load || 1, l.reps))) })).sort((a, b) => a.at - b.at)

  const prs = logged.map((id) => {
    const ls = sets.filter((s) => s.exerciseId === id)
    const best = ls.reduce((b, l) => (e1rm(l.load || 1, l.reps) > e1rm(b.load || 1, b.reps) ? l : b), ls[0])
    return { id, best }
  }).sort((a, b) => b.best.at - a.best.at).slice(0, 5)

  return (
    <main className="screen">
      <div>
        <div className="eyebrow">This week · {new Set(weekSets.map((s) => s.sessionId)).size} of 4 sessions</div>
        <h1>Progress</h1>
      </div>

      <div className="card">
        <div className="between">
          <label htmlFor="ex-pick" className="visually-hidden">Exercise</label>
          <select id="ex-pick" value={chosen} onChange={(e) => setPick(e.target.value)} style={{ background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--line)', borderRadius: 10, minHeight: 40, padding: '0 8px', maxWidth: '70%' }}>
            {(logged.length ? logged : ALL_EXERCISES.map((e) => e.id)).map((id) => <option key={id} value={id}>{exercise(id).name}</option>)}
          </select>
          <span className="small muted">est. max</span>
        </div>
        <Chart points={points} unit={ex.load === 'bodyweight' ? 'reps' : ex.load === 'powerblock' ? 'lb' : 'kg'} />
      </div>

      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="between"><h2>Hard sets this week</h2><span className="small muted">target {WEEKLY_SET_TARGET.min}+</span></div>
        <div style={{ display: 'grid', gridTemplateColumns: '82px minmax(0, 1fr) 44px', gap: '8px 10px', alignItems: 'center', fontSize: 13 }}>
          {MUSCLES.map(([m, label]) => (
            <div key={m} style={{ display: 'contents' }}>
              <span>{label}</span>
              <div className="bar-track"><div className="bar-fill" style={{ width: `${Math.min(100, (counts[m] / WEEKLY_SET_TARGET.min) * 100)}%` }} /></div>
              <span className="muted" style={{ textAlign: 'right' }}>{counts[m]}/{WEEKLY_SET_TARGET.min}</span>
            </div>
          ))}
        </div>
      </div>

      {prs.length > 0 && (
        <>
          <div className="section-label">Best sets</div>
          {prs.map(({ id, best }) => (
            <div key={id} className="card tight between" style={{ fontSize: 14 }}>
              <span>{exercise(id).name}</span>
              <span style={{ fontWeight: 600 }}>{formatLoad(exercise(id).load, settings, best.load)} × {best.reps}</span>
            </div>
          ))}
        </>
      )}

      {sessions.length > 0 && (
        <>
          <div className="section-label">History</div>
          {sessions.map((s) => (
            <div key={s.id} className="card tight between small">
              <span>{new Date(s.startedAt).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })} · {day(s.dayId).name}</span>
              <span className="muted">{s.endedAt ? `${Math.round((s.endedAt - s.startedAt) / 60000)} min · ${sets.filter((x) => x.sessionId === s.id).length} sets` : 'not finished'}</span>
            </div>
          ))}
        </>
      )}
      {sets.length === 0 && <div className="card dashed small muted">No workouts logged yet. Finish your first session and your progress shows up here.</div>}
    </main>
  )
}
