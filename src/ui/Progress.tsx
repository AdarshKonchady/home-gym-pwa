import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from '../db'
import { barWeight, formatLoad } from '../domain/equipment'
import { ALL_EXERCISES, exercise } from '../domain/exercises'
import { day, isCareDay, WEEKLY_SET_TARGET } from '../domain/program'
import { loggedVolume, MUSCLES } from '../domain/volume'
import type { Settings, SetLog } from '../domain/types'
import { e1rm, painLog, setE1rm } from '../session'

function weekStart(d = new Date()) {
  const x = new Date(d)
  const dow = (x.getDay() + 6) % 7
  x.setHours(0, 0, 0, 0)
  x.setDate(x.getDate() - dow)
  return x.getTime()
}

const fmtSets = (n: number) => (Number.isInteger(n) ? String(n) : `${Math.floor(n)}½`)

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
      {[0.25, 0.5, 0.75].map((f) => <line key={f} x1={0} x2={W} y1={H * f} y2={H * f} stroke="var(--line)" />)}
      <path d={d} fill="none" stroke="var(--accent)" strokeWidth={2.5} strokeLinejoin="round" />
      {points.map((p, i) => <circle key={i} cx={x(i)} cy={y(p.v)} r={i === points.length - 1 ? 5 : 3.5} fill="var(--accent)" />)}
      <text x={W - pad} y={14} textAnchor="end" fontSize={12} fontWeight={600} fill="var(--text)">{last.v.toFixed(1)} {unit}</text>
      <text x={pad} y={H - 2} fontSize={10.5} fill="var(--muted)">{lo.toFixed(1)}</text>
    </svg>
  )
}

/** One value per session for the chart: estimated max for loaded lifts, best reps for bodyweight ones. */
function seriesFor(id: string, sets: SetLog[], settings: Settings): { points: { at: number; v: number }[]; unit: string } {
  const ex = exercise(id)
  const bySession = new Map<number, SetLog[]>()
  for (const s of sets.filter((x) => x.exerciseId === id)) bySession.set(s.sessionId, [...(bySession.get(s.sessionId) ?? []), s])
  const groups = [...bySession.values()]
  if (ex.load === 'bodyweight' || (ex.load === 'bodyweight-plus' && !sets.some((s) => s.exerciseId === id && s.load > 0))) {
    return { points: groups.map((ls) => ({ at: ls[0].at, v: Math.max(...ls.map((l) => l.reps)) })).sort((a, b) => a.at - b.at), unit: 'reps' }
  }
  if (ex.load === 'bodyweight-plus') {
    // once weight goes on, chart the estimated max of the added weight
    return { points: groups.filter((ls) => ls.some((l) => l.load > 0)).map((ls) => ({ at: ls[0].at, v: Math.max(...ls.map((l) => e1rm(l.load, l.reps))) })).sort((a, b) => a.at - b.at), unit: 'lb added' }
  }
  return { points: groups.map((ls) => ({ at: ls[0].at, v: Math.max(...ls.map((l) => setE1rm(l, settings))) })).sort((a, b) => a.at - b.at), unit: ex.load === 'powerblock' ? 'lb' : 'kg' }
}

export function Progress({ settings }: { settings: Settings }) {
  const sets = useLiveQuery(() => db.sets.toArray(), []) ?? []
  const sessions = useLiveQuery(() => db.sessions.orderBy('startedAt').reverse().toArray(), []) ?? []
  const pains = useLiveQuery(painLog, []) ?? []
  const careIds = new Set(sessions.filter((s) => isCareDay(s.dayId)).map((s) => s.id!))
  const gymSets = sets.filter((s) => !careIds.has(s.sessionId))
  const logged: string[] = [...new Set(gymSets.map((s) => s.exerciseId))]
  const [pick, setPick] = useState<string>('')
  const chosen = pick || logged[0] || 'db-bench'
  const ex = exercise(chosen)
  const { points, unit } = seriesFor(chosen, sets, settings)
  const guessedBar = (ex.load === 'bar' && settings.barKg == null) || (ex.load === 'ezbar' && settings.ezKg == null)

  const since = weekStart()
  const weekSessions = sessions.filter((s) => s.startedAt >= since && !!s.endedAt)
  const workouts = weekSessions.filter((s) => !isCareDay(s.dayId)).length
  const careDone = weekSessions.filter((s) => s.dayId === 'care-triceps').length
  const weekGym = gymSets.filter((s) => s.at >= since)
  const { direct, half } = loggedVolume(weekGym.map((s) => s.exerciseId))
  const careWeek = sets.filter((s) => s.at >= since && careIds.has(s.sessionId)).length
  const lastPain = [...pains].reverse().find((p) => p.dayId === 'care-triceps')
  const SCALE = WEEKLY_SET_TARGET.max

  // exercises skipped mid-workout in the last four weeks, most often first
  const skipCounts = new Map<string, number>()
  for (const s of sessions) if (s.endedAt && s.startedAt >= Date.now() - 28 * 86_400_000) for (const id of s.skipped ?? []) skipCounts.set(id, (skipCounts.get(id) ?? 0) + 1)
  const skips = [...skipCounts].sort((x, y) => y[1] - x[1])

  const prs = logged.map((id) => {
    const ls = gymSets.filter((s) => s.exerciseId === id)
    const best = ls.reduce((b, l) => (setE1rm(l, settings) > setE1rm(b, settings) ? l : b), ls[0])
    return { id, best }
  }).sort((a, b) => b.best.at - a.best.at).slice(0, 5)

  return (
    <main className="screen flow">
      <div>
        <div className="eyebrow">This week · {workouts} of 4 workouts{careDone ? ` · ${careDone} care ${careDone === 1 ? 'session' : 'sessions'}` : ''}</div>
        <h1>Progress</h1>
      </div>

      <div className="card">
        <div className="between">
          <label htmlFor="ex-pick" className="visually-hidden">Exercise</label>
          <select id="ex-pick" value={chosen} onChange={(e) => setPick(e.target.value)} style={{ background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--line)', borderRadius: 10, minHeight: 40, padding: '0 8px', maxWidth: '70%' }}>
            {(logged.length ? logged : ALL_EXERCISES.map((e) => e.id)).map((id) => <option key={id} value={id}>{exercise(id).name}</option>)}
          </select>
          <span className="small muted">{unit === 'reps' ? 'best reps' : 'est. max'}</span>
        </div>
        <Chart points={points} unit={unit} />
        {(ex.load === 'bar' || ex.load === 'ezbar') && points.length >= 2 && (
          <div className="small muted">Includes the {barWeight(ex.load, settings)} kg {guessedBar ? 'guessed ' : ''}bar weight{guessedBar ? ' — weigh it on the Gear tab' : ''}.</div>
        )}
      </div>

      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="between"><h2>Hard sets this week</h2><span className="small muted">target {WEEKLY_SET_TARGET.min}–{WEEKLY_SET_TARGET.max}</span></div>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 6.5rem) minmax(0, 1fr) 2.5rem', gap: '8px 10px', alignItems: 'center', fontSize: '0.9375rem' }}>
          {MUSCLES.map(([m, label]) => {
            const total = direct[m] + half[m]
            return (
              <div key={m} style={{ display: 'contents' }}>
                <span>{label}</span>
                <div className="bar-track" style={{ position: 'relative', display: 'flex', overflow: 'hidden' }} role="img" aria-label={`${label}: ${fmtSets(direct[m])} direct sets and ${fmtSets(half[m])} from helping`}>
                  <div className="bar-fill" style={{ width: `${Math.min(100, (direct[m] / SCALE) * 100)}%`, borderRadius: 0 }} />
                  <div className="bar-fill" style={{ width: `${Math.min(100, (half[m] / SCALE) * 100)}%`, opacity: 0.4, borderRadius: 0 }} />
                  <div aria-hidden="true" style={{ position: 'absolute', left: `${(WEEKLY_SET_TARGET.min / SCALE) * 100}%`, top: -2, bottom: -2, width: 2, background: 'var(--text)', opacity: 0.6 }} />
                </div>
                <span className="muted" style={{ textAlign: 'right' }}>{fmtSets(total)}</span>
              </div>
            )
          })}
        </div>
        <div className="small muted">Solid = direct sets · faded = half credit from presses and rows · line = {WEEKLY_SET_TARGET.min} sets. Triceps-care sets aren't counted here.</div>
      </div>

      {(careWeek > 0 || lastPain) && (
        <div className="card tight between small">
          <span>Care work this week: {careWeek} {careWeek === 1 ? 'set' : 'sets'}</span>
          {lastPain && <span className="muted">last pain {lastPain.pain}/10{lastPain.when === 'morning' ? ' (next morning)' : ''}</span>}
        </div>
      )}

      {prs.length > 0 && (
        <>
          <div className="section-label">Best sets</div>
          {prs.map(({ id, best }) => (
            <div key={id} className="card tight between" style={{ fontSize: '1rem' }}>
              <span>{exercise(id).name}</span>
              <span style={{ fontWeight: 600 }}>{formatLoad(exercise(id).load, settings, best.load)} × {best.reps}</span>
            </div>
          ))}
        </>
      )}

      {skips.length > 0 && (
        <>
          <div className="section-label">Skipped in the last 4 weeks</div>
          {skips.map(([id, n]) => (
            <div key={id} className="card tight between" style={{ fontSize: '1rem' }}>
              <span>{safeExName(id)}</span>
              <span className="muted">{n === 1 ? 'once' : `${n} times`}</span>
            </div>
          ))}
        </>
      )}

      {sessions.length > 0 && (
        <>
          <div className="section-label">History</div>
          {sessions.slice(0, 12).map((s) => (
            <div key={s.id} className="card tight small">
              <div className="between">
                <span>{new Date(s.startedAt).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })} · {safeName(s.dayId)}</span>
                <span className="muted">{s.endedAt ? `${Math.round((s.endedAt - s.startedAt) / 60000)} min · ${sets.filter((x) => x.sessionId === s.id).length} sets` : 'not finished'}</span>
              </div>
              {!!s.skipped?.length && <div className="muted" style={{ marginTop: 4 }}>Skipped: {s.skipped.map(safeExName).join(', ')}</div>}
            </div>
          ))}
        </>
      )}
      {sets.length === 0 && <div className="card dashed small muted">No workouts logged yet. Finish your first session and your progress shows up here.</div>}
    </main>
  )
}

function safeName(id: string) {
  try { return day(id).name } catch { return id }
}

function safeExName(id: string) {
  try { return exercise(id).name } catch { return id }
}
