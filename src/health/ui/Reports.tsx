import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { addDays, dayOf, localDate, weekStats, type Report } from '../model'
import { finishedSince, needMonth, useHealth } from '../store'
import { Card, DayBars, fullDate, longDate, n0, Notices } from './parts'

function Tile({ label, value, sub }: { label: string; value: string; sub: string }) {
  return <div className="card tight"><div className="small muted">{label}</div><div className="big-num">{value}</div><div className="small muted">{sub}</div></div>
}

function ClaudeReport({ r, open }: { r: Report; open: boolean }) {
  return (
    <details className="card" open={open}>
      <summary className="card-sum"><span><strong>{r.title}</strong><span className="small muted" style={{ display: 'block' }}>{fullDate(r.date)}</span></span><span className="muted">⌄</span></summary>
      <p style={{ margin: '8px 0' }}>{r.summary}</p>
      {r.points.length > 0 && <ul style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 4 }}>{r.points.map((x) => <li key={x}>{x}</li>)}</ul>}
      {r.next.length > 0 && <div className="card good" style={{ marginTop: 10 }}><strong>Next steps</strong><ol style={{ margin: '4px 0 0', paddingLeft: 20 }}>{r.next.map((x) => <li key={x}>{x}</li>)}</ol></div>}
    </details>
  )
}

/** /reports — the last seven days in numbers, then the reports Claude writes. */
export function Reports() {
  const { docs } = useHealth()
  const today = localDate()
  const [end, setEnd] = useState(today)
  useEffect(() => { needMonth(end); needMonth(addDays(end, -13)) }, [end])
  const w = weekStats(docs, end), p = docs.profile
  const from = w.days[0].date
  const startMs = new Date(`${from}T00:00:00`).getTime(), endMs = new Date(`${addDays(end, 1)}T00:00:00`).getTime()
  const workouts = useLiveQuery(async () => (await finishedSince(startMs)).filter((s) => s.startedAt < endMs).length, [startMs, endMs]) ?? 0
  const change = w.weight != null && w.weightBefore != null ? w.weight - w.weightBefore : null
  const reports = [...docs.reports].sort((a, b) => b.date.localeCompare(a.date))
  return (
    <main className="screen">
      <h1>Reports</h1>
      <Notices />
      <div className="between">
        <button className="btn icon" aria-label="Week before" onClick={() => setEnd(addDays(end, -7))}>‹</button>
        <strong aria-live="polite">{end === today ? 'Last 7 days' : `${longDate(from)} to ${longDate(end)}`}</strong>
        <button className="btn icon" aria-label="Week after" disabled={end >= today} onClick={() => setEnd(addDays(end, 7) > today ? today : addDays(end, 7))}>›</button>
      </div>
      <div className="tiles">
        <Tile label="Calories a day" value={w.logged ? n0(w.kcal) : '—'} sub={w.logged ? `average of ${w.logged} logged ${w.logged === 1 ? 'day' : 'days'}` : 'no food logged'} />
        <Tile label="Protein a day" value={w.logged ? `${n0(w.protein)} g` : '—'} sub={`target ${p.proteinMin}–${p.proteinMax} g`} />
        <Tile label="Workouts" value={String(workouts)} sub="finished" />
        <Tile label="Vitamins" value={w.vitaminsDue ? `${w.vitamins}/${w.vitaminsDue}` : '—'} sub="taken" />
        {w.weight != null && <Tile label="Weight" value={`${w.weight.toFixed(1)} kg`} sub={change == null ? 'average this week' : `${change >= 0 ? '+' : '−'}${Math.abs(change).toFixed(1)} kg from the week before`} />}
      </div>
      <div className="cols even">
      <DayBars key={`c${end}`} title="Calories" color="var(--cal)" unit="cal" goal={p.kcal} goalLabel={p.kcal.toLocaleString('en-US')} data={w.days.map((d) => ({ date: d.date, value: d.kcal, logged: d.logged }))} />
      <DayBars key={`p${end}`} title="Protein" color="var(--pro)" unit="g" goal={p.proteinMin} goalLabel={`${p.proteinMin}+ g`} data={w.days.map((d) => ({ date: d.date, value: d.protein, logged: d.logged }))} />
      </div>
      <div className="cols even"><div className="col">
      <details className="card">
        <summary className="card-sum"><strong>Day by day</strong><span className="muted">⌄</span></summary>
        <table className="table" style={{ marginTop: 6 }}>
          <thead><tr><th>Day</th><th className="r">Calories</th><th className="r">Protein</th><th className="r">Weight</th></tr></thead>
          <tbody>{w.days.map((d) => <tr key={d.date}><td>{longDate(d.date)}</td><td className="r">{d.logged ? n0(d.kcal) : '—'}</td><td className="r">{d.logged ? `${n0(d.protein)} g` : '—'}</td><td className="r">{dayOf(docs, d.date).weight ?? '—'}</td></tr>)}</tbody>
        </table>
      </details>
      </div><div className="col">
      <h2 className="phone-only" style={{ marginTop: 8 }}>From Claude</h2>
      {reports.length ? reports.map((r, i) => <ClaudeReport key={r.id} r={r} open={i === 0} />) : <Card title="No reports yet"><div className="small muted">Claude’s weekly reports will show up here.</div></Card>}
      </div></div>
    </main>
  )
}
