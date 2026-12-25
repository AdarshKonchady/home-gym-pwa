import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { mondayOf } from '../../domain/cycle'
import { exercise } from '../../domain/exercises'
import { day } from '../../domain/program'
import type { Settings } from '../../domain/types'
import { navigate } from '../../lib/router'
import { todaysMinutes, usePlan, useToday } from '../../ui/plan'
import { ThemeButton } from '../../ui/Appearance'
import { IconCheck } from '../../ui/Icons'
import { addDays, dayOf, localDate, topFoods, totals, vitaminsFor, type Food } from '../model'
import { change, finishedSince, useHealth } from '../store'
import { Card, clock, daysUntil, fullDate, longDate, More, n0, newId, Notices, shortDay, useToast } from './parts'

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
    <section className="hero">
      <div style={{ minWidth: 0 }}>
        <div className="sub">Workout · {done ? `${week} this week` : `${Math.round(plan.estimatedSec / 60)} min${scheduled ? '' : ' · rest day, optional'}`}</div>
        <h2>{done ? 'Done for today' : day(dayId).name}</h2>
        <div className="sub">{done ? 'Nice work. Rest up.' : `${names.length} moves · ${week} done this week`}</div>
      </div>
      <button onClick={() => navigate('/', { replace: true })}>{done ? 'What’s next' : 'Open'}</button>
    </section>
  )
}

/** The last seven days: a dot means food was logged. Tap one to see that day. */
function Week({ date }: { date: string }) {
  const { docs } = useHealth()
  return (
    <div className="week">
      {Array.from({ length: 7 }, (_, i) => addDays(date, i - 6)).map((d) => {
        const on = dayOf(docs, d).meals.length > 0
        return <button key={d} aria-current={d === date ? 'date' : undefined} aria-label={`${longDate(d)}, ${on ? 'food logged' : 'no food logged'}`} onClick={() => navigate(d === date ? '/food' : `/food?date=${d}`)}>{shortDay(d)}<b>{Number(d.slice(8))}</b><i className={on ? 'on' : ''} /></button>
      })}
    </div>
  )
}

function Rings({ kcal, protein, kcalGoal, proteinGoal }: { kcal: number; protein: number; kcalGoal: number; proteinGoal: number }) {
  const ring = (r: number, v: number, goal: number, color: string) => {
    const len = 2 * Math.PI * r, on = goal > 0 ? Math.min(1, v / goal) * len : 0
    return <><circle cx="64" cy="64" r={r} stroke="var(--card-2)" />{on > 0 && <circle cx="64" cy="64" r={r} stroke={color} strokeDasharray={`${on} ${len}`} />}</>
  }
  const row = (label: string, color: string, v: string, left: number, unit: string, goal: number) => (
    <div>
      <div className="key"><span className="dot" style={{ background: color }} />{label}</div>
      <div className="big-num" style={{ fontSize: '1.875rem', fontWeight: 800, margin: '2px 0', fontVariantNumeric: 'tabular-nums' }}>{v}</div>
      <div className="small muted">{left > 0 ? `${n0(left)}${unit} left of ${n0(goal)}${unit}` : 'Target reached'}</div>
    </div>
  )
  return (
    <section className="card rings">
      <svg viewBox="0 0 128 128" aria-hidden="true"><g fill="none" strokeWidth="13" strokeLinecap="round" transform="rotate(-90 64 64)">{ring(56, kcal, kcalGoal, 'var(--cal)')}{ring(39, protein, proteinGoal, 'var(--pro)')}</g></svg>
      <div style={{ flex: '1 1 8rem', display: 'flex', flexDirection: 'column', gap: 12 }}>
        {row('Calories', 'var(--cal)', n0(kcal), kcalGoal - kcal, '', kcalGoal)}
        {row('Protein', 'var(--pro)', `${n0(protein)} g`, proteinGoal - protein, ' g', proteinGoal)}
      </div>
    </section>
  )
}

function QuickAdd({ date, show }: { date: string; show: (text: string, undo: () => void) => void }) {
  const { docs } = useHealth()
  // the order is kept while the screen is open, so a tile never moves under your finger
  const [ids] = useState(() => topFoods(docs, date).map((f) => f.id))
  const foods = ids.map((id) => docs.foods.find((f) => f.id === id)).filter((f) => f != null)
  const meals = dayOf(docs, date).meals
  const add = (f: Food) => {
    const id = newId()
    change({ type: 'meal.add', date, meal: { id, at: clock(), name: f.name, kcal: f.kcal, protein: f.protein, ...(f.est ? { est: true } : {}) } })
    show(`Added ${f.name}`, () => change({ type: 'meal.remove', date, id }))
  }
  return (
    <Card title="Quick add" right={<More to="/food">All foods</More>}>
      {foods.length ? (
        <div className="quick">{foods.map((f) => {
          const n = meals.filter((m) => m.name === f.name).length
          return <button key={f.id} aria-label={`Add ${f.name}, ${f.unit}${n ? `. ${n} today` : ''}`} onClick={() => add(f)}><span style={{ minWidth: 0 }}><strong>{f.name}</strong><span className="small muted">{f.est ? '~' : ''}{n0(f.kcal)} cal · {n0(f.protein)} g</span></span><span className="plus">{n ? `×${n}` : '+'}</span></button>
        })}</div>
      ) : <div className="small muted">Add your regular foods under Food, and they show up here.</div>}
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
  const [toast, show] = useToast()
  const p = docs.profile, t = totals(dayOf(docs, date))
  const due = [...docs.medical.due].filter((x) => daysUntil(x.by) <= 60).sort((a, b) => a.by.localeCompare(b.by))
  const report = [...docs.reports].sort((a, b) => b.date.localeCompare(a.date))[0]
  if (!loaded) return <main className="screen" aria-busy="true"><h1>Today</h1><Notices /><div className="muted">Loading…</div></main>
  return (
    <main className="screen">
      <div className="between">
        <div><div className="eyebrow">{longDate(date)}</div><h1>Today</h1></div>
        <div className="row phone-only" style={{ gap: 8 }}><ThemeButton /><button className="chip" onClick={() => navigate('/targets')}>Settings</button></div>
      </div>
      <Notices />
      <Week date={date} />
      <div className="cols"><div className="col">
      <Rings kcal={t.kcal} protein={t.protein} kcalGoal={p.kcal} proteinGoal={p.proteinMin} />
      <QuickAdd key={date} date={date} show={show} />
      <Card title="Vitamins"><Ticks date={date} /></Card>
      </div><div className="col">
      <WorkoutCard settings={settings} />
      <WeightCard date={date} />
      {due.length > 0 && (
        <Card title="Coming up" right={<More to="/medical">Medical</More>}>
          {due.map((x) => { const d = daysUntil(x.by); return <div key={x.id} className="between"><span>{x.text}</span><span className="small" style={{ flexShrink: 0, color: d < 0 ? 'var(--rest)' : 'var(--muted)' }}>{d < 0 ? 'Overdue' : d === 0 ? 'Today' : fullDate(x.by)}</span></div> })}
        </Card>
      )}
      {report && <Card title="Latest report" right={<More to="/reports">Reports</More>}><strong>{report.title}</strong><div className="muted">{report.summary}</div></Card>}
      </div></div>
      {toast}
    </main>
  )
}
