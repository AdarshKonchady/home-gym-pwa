import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { mondayOf } from '../../domain/cycle'
import { exercise } from '../../domain/exercises'
import { day } from '../../domain/program'
import type { Settings } from '../../domain/types'
import { navigate } from '../../lib/router'
import { todaysMinutes, usePlan, useToday } from '../../ui/plan'
import { IconCheck, IconPlay } from '../../ui/Icons'
import { addDays, dayOf, localDate, totals, vitaminsFor } from '../model'
import { change, finishedSince, useHealth } from '../store'
import { Card, daysUntil, fullDate, longDate, Meter, More, Notices } from './parts'

export function Ticks({ date }: { date: string }) {
  const { docs } = useHealth()
  const day = dayOf(docs, date), list = vitaminsFor(docs.medical, date)
  if (!list.length) return <div className="small muted">None yet. Add them under Medical.</div>
  return (
    <>
      {list.map((v) => {
        const on = !!day.ticks[v.id]
        return (
          <button key={v.id} role="checkbox" aria-checked={on} className="tick" onClick={() => change({ type: 'tick', date, id: v.id, on: !on })}>
            <span className="box">{on && <IconCheck />}</span>
            <span><span style={{ display: 'block', fontWeight: 600 }}>{v.name}</span><span className="small muted">{v.dose}</span></span>
          </button>
        )
      })}
    </>
  )
}

function WorkoutCard({ settings }: { settings: Settings }) {
  const info = useToday(settings)
  const week = useLiveQuery(async () => (await finishedSince(mondayOf(Date.now()))).length, []) ?? 0
  if (!info) return null
  return <WorkoutFor key={info.dayId} dayId={info.dayId} settings={settings} done={info.doneToday} scheduled={info.scheduled} week={week} />
}
function WorkoutFor({ dayId, settings, done, scheduled, week }: { dayId: string; settings: Settings; done: boolean; scheduled: boolean; week: number }) {
  const plan = usePlan(dayId, todaysMinutes(settings.defaultMinutes), settings)
  const names = plan.blocks.flatMap((b) => b.items.map((s) => exercise(s.exerciseId).name.split(' (')[0]))
  return (
    <Card title="Workout" right={<span className="small muted">{week} this week</span>}>
      <div><strong>{done ? 'Done for today' : day(dayId).name}</strong>{!done && <span className="muted"> · about {Math.round(plan.estimatedSec / 60)} min{scheduled ? '' : ' · rest day, optional'}</span>}</div>
      {!done && <div className="small muted">{names.join(', ')}</div>}
      <button className={done ? 'btn' : 'btn accent-outline'} onClick={() => navigate('/', { replace: true })}>{done ? 'See what’s next' : <><IconPlay /> Open workout</>}</button>
    </Card>
  )
}

function WeightCard({ date }: { date: string }) {
  const { docs } = useHealth()
  const w = dayOf(docs, date).weight
  const [v, setV] = useState('')
  const [edit, setEdit] = useState(false)
  if (docs.profile.weightFrom && date < docs.profile.weightFrom) return null
  const last = Array.from({ length: 14 }, (_, i) => dayOf(docs, addDays(date, -i - 1)).weight).find((x) => x != null)
  const kg = Number(v.replace(',', '.'))
  const ok = v !== '' && kg >= 20 && kg <= 400
  return (
    <Card title="Weight" right={<span className="small muted">{docs.profile.weightGoal ? `Goal ${docs.profile.weightGoal} kg` : ''}</span>}>
      {w != null && !edit ? (
        <div className="between"><span><span className="big-num" style={{ fontSize: '1.75rem' }}>{w}</span> <span className="muted small">kg today</span></span><button className="link-btn" onClick={() => { setV(String(w)); setEdit(true) }}>Change</button></div>
      ) : (
        <form className="row" onSubmit={(e) => { e.preventDefault(); if (ok) { change({ type: 'weight', date, kg: Math.round(kg * 10) / 10 }); setEdit(false); setV('') } }}>
          <label className="field" style={{ flex: 1 }}><span className="visually-hidden">Weight in kilograms</span><input inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} placeholder={last != null ? `Last: ${last} kg` : 'kg'} /></label>
          <button className="btn accent-outline" disabled={!ok}>Save</button>
        </form>
      )}
      <div className="small muted">Best in the morning before eating, 2–3 times a week.</div>
    </Card>
  )
}

/** /hub — today at a glance: food, vitamins, workout, and what's coming up. */
export function Hub({ settings }: { settings: Settings }) {
  const { docs, loaded } = useHealth()
  const date = localDate()
  const p = docs.profile, t = totals(dayOf(docs, date))
  const due = [...docs.medical.due].filter((x) => daysUntil(x.by) <= 60).sort((a, b) => a.by.localeCompare(b.by))
  const report = [...docs.reports].sort((a, b) => b.date.localeCompare(a.date))[0]
  if (!loaded) return <main className="screen" aria-busy="true"><h1>Today</h1><Notices /><div className="muted">Loading…</div></main>
  return (
    <main className="screen">
      <div className="between">
        <div><div className="eyebrow">{longDate(date)}</div><h1>Today</h1></div>
        <button className="chip" onClick={() => navigate('/targets')}>Targets</button>
      </div>
      <Notices />
      <Card title="Food" right={<More to="/food">Details</More>}>
        <Meter label="Calories" value={t.kcal} goal={p.kcal} goalText={p.kcal.toLocaleString('en-US')} unit="cal" />
        <Meter label="Protein" value={t.protein} goal={p.proteinMin} goalText={`${p.proteinMin}–${p.proteinMax} g`} unit="g" />
        <button className="btn primary" onClick={() => navigate('/food', { replace: true })}>+ Add food</button>
      </Card>
      <Card title="Vitamins"><Ticks date={date} /></Card>
      <WorkoutCard settings={settings} />
      <WeightCard date={date} />
      {due.length > 0 && (
        <Card title="Coming up" right={<More to="/medical">Medical</More>}>
          {due.map((x) => { const d = daysUntil(x.by); return <div key={x.id} className="between"><span>{x.text}</span><span className="small" style={{ flexShrink: 0, color: d < 0 ? 'var(--rest)' : 'var(--muted)' }}>{d < 0 ? 'Overdue' : d === 0 ? 'Today' : fullDate(x.by)}</span></div> })}
        </Card>
      )}
      {report && <Card title="Latest report" right={<More to="/reports">Reports</More>}><strong>{report.title}</strong><div className="muted">{report.summary}</div></Card>}
    </main>
  )
}
