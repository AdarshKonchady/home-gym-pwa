import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db, saveBackup } from '../db'
import { cycleLabel } from '../domain/cycle'
import { formatLoad } from '../domain/equipment'
import { exercise } from '../domain/exercises'
import { initialState } from '../domain/overload'
import { day, WEEK_LABELS } from '../domain/program'
import { fitSession } from '../domain/timefit'
import { planSets } from '../domain/timefit'
import { mondayOf } from '../domain/cycle'
import type { ProgressState, Settings, Slot } from '../domain/types'
import { Demo } from '../demo/Demo'
import { fmtClock, unlockAudio } from '../lib/device'
import { painLog, startSession, type ActiveSession } from '../session'
import { IconChevron, IconClock, IconGrid, IconPlay, IconUp } from './Icons'
import { MovesGrid } from './MovesGrid'
import { goBack, navigate, withQuery } from '../lib/router'
import { todaysMinutes, useToday, usePlan, type TodayInfo } from './plan'

export function ExerciseRow({ slot, settings, progress, restSec, restLabel }: { slot: Slot; settings: Settings; progress?: ProgressState; restSec: number; restLabel?: string }) {
  const ex = exercise(slot.exerciseId)
  const p = progress ?? initialState(slot, settings)
  const up = p.note?.startsWith('Up to the next weight')
  return (
    <div className="card tight ex-row">
      <div className="thumb"><Demo demo={ex.demo} still={0.35} label="" crop /></div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="name">{ex.name}</div>
        <div className="sub">{slot.sets} × {slot.repMin === slot.repMax ? slot.repMin : `${slot.repMin}–${slot.repMax}`}{ex.perSide ? ' each side' : ''} · {restLabel ?? `${fmtClock(restSec)} rest`}</div>
      </div>
      <div className="load">
        <div>{formatLoad(ex.load, settings, p.load)}</div>
        {up ? <span className="tag up">↑ new weight</span> : p.note ? <span className="small muted">{p.note.split(' — ')[0].replace('Same weight', 'same')}</span> : null}
      </div>
    </div>
  )
}

function CareCard({ settings, onStart, active }: { settings: Settings; onStart: (a: ActiveSession) => void; active: ActiveSession | null }) {
  const info = useLiveQuery(async () => {
    const since = mondayOf(Date.now())
    const week = await db.sessions.filter((x) => x.dayId === 'care-triceps' && !!x.endedAt && x.startedAt >= since).count()
    const pains = (await painLog()).filter((p) => p.dayId === 'care-triceps').slice(-3)
    return { week, pains }
  }, [])
  const [busy, setBusy] = useState(false)
  const start = async (id: 'care-triceps' | 'care-foosball') => {
    if (active) { navigate('/workout'); return }
    unlockAudio()
    setBusy(true)
    onStart(await startSession(fitSession(day(id), 30), settings))
  }
  const careMin = Math.round(fitSession(day('care-triceps'), 30).estimatedSec / 60)
  const warmMin = Math.round(fitSession(day('care-foosball'), 30).estimatedSec / 60)
  const last = info?.pains[info.pains.length - 1]
  const flag = (info?.pains.slice(-2).filter((p) => p.pain >= 6).length ?? 0) >= 2
  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8, borderColor: 'rgba(142,197,255,0.45)' }}>
      <div className="between">
        <h2>Triceps care</h2>
        <span className="small muted">{info?.week ?? 0}/3 this week</span>
      </div>
      <div className="small muted">~{careMin} min · holds, kickbacks, close-grip push-ups, overhead extensions, forearm rotation.{last ? ` Last pain: ${last.pain}/10.` : ''}</div>
      {flag && <div className="small" style={{ color: 'var(--rest)' }}>Pain was 6+ twice in a row. Keep the weights light and get it checked by a physio.</div>}
      <div className="row">
        <button className="btn accent-outline" style={{ flex: 1.2 }} disabled={busy} onClick={() => start('care-triceps')}>Start care</button>
        <button className="btn" style={{ flex: 1 }} disabled={busy} onClick={() => start('care-foosball')}>Pre-foosball · {warmMin} min</button>
      </div>
    </div>
  )
}

function BackupNudge() {
  const state = useLiveQuery(async () => {
    const done = await db.sessions.filter((x) => !!x.endedAt).count()
    const last = (await db.kv.get('lastBackupAt'))?.value as number | undefined
    return { done, last }
  }, [])
  const [msg, setMsg] = useState('')
  if (!state || state.done < 3) return null
  const days = state.last ? (Date.now() - state.last) / 86400000 : Infinity
  if (days < 7 && !msg) return null
  return (
    <div className="card between" role="status">
      <div className="small" style={{ fontSize: 13 }}>{msg || (state.last ? `Last backup ${Math.floor(days)} days ago.` : `${state.done} workouts and no backup yet.`)}</div>
      {!msg && <button className="btn accent-outline" style={{ minHeight: 40 }} onClick={async () => {
        const r = await saveBackup()
        if (r) setMsg(r === 'shared' ? 'Backup saved.' : 'Backup downloaded.')
      }}>Back up</button>}
    </div>
  )
}

type TodayProps = { settings: Settings; active: ActiveSession | null; onStart: (a: ActiveSession) => void; view: 'list' | 'moves'; focus?: string | null }

export function Today(props: TodayProps) {
  const info = useToday()
  if (!info) return <main className="screen" aria-busy="true" />
  return <TodayFor key={info.dayId} info={info} {...props} />
}

function TodayFor({ info, settings, active, onStart, view, focus }: TodayProps & { info: TodayInfo }) {
  const { dayId, scheduled, doneToday } = info
  const minutes = todaysMinutes(settings.defaultMinutes)
  const plan = usePlan(dayId, minutes, settings.care)
  const t = day(dayId)
  const progress = useLiveQuery(() => db.progress.toArray(), []) ?? []
  const pmap = Object.fromEntries(progress.map((p) => [p.exerciseId, p]))
  const ups = plan.blocks.flatMap((b) => b.items).filter((s) => pmap[s.exerciseId]?.note?.startsWith('Up to the next weight')).length
  const dow = WEEK_LABELS.find(([d]) => d === new Date().getDay())?.[1]
  const [starting, setStarting] = useState(false)

  const start = async () => {
    if (active) { navigate('/workout'); return }
    unlockAudio()
    setStarting(true)
    onStart(await startSession(plan, settings))
  }

  if (view === 'moves') {
    return (
      <MovesGrid title={`${t.name} moves`} subtitle={`${plan.blocks.reduce((n, b) => n + b.items.length, 0)} exercises · tap one to see it larger`} settings={settings} onClose={() => goBack('/')}
        focus={focus != null ? Number(focus) : null} onFocus={(i) => navigate(withQuery('focus', String(i)))} onUnfocus={() => goBack('/today/moves')}
        items={plan.blocks.flatMap((b) => b.items.map((s) => ({ slot: { ...s, restSec: b.restSec }, load: (pmap[s.exerciseId] ?? initialState(s, settings)).load, superset: b.items.length > 1 })))} />
    )
  }

  return (
    <main className="screen">
      <div>
        <div className="eyebrow">{scheduled ? dow : doneToday ? `${dow} · next workout` : `${dow} · rest day — next up`}</div>
        <div className="between" style={{ marginTop: 4 }}>
          <h1>{t.name}</h1>
          <button className="chip" onClick={() => navigate('/today/time')} aria-label={`Change session length, now about ${Math.round(plan.estimatedSec / 60)} minutes`}>
            <IconClock /> ~{Math.round(plan.estimatedSec / 60)} min <IconChevron />
          </button>
        </div>
        <div className="eyebrow" style={{ marginTop: 4 }}>{plan.blocks.reduce((n, b) => n + b.items.length, 0)} exercises · {planSets(plan)} sets · {t.bias}</div>
        {plan.cycle && <div className="small" style={{ marginTop: 4, color: plan.cycle.deload ? 'var(--info)' : 'var(--muted)' }}>{cycleLabel(plan.cycle)}</div>}
      </div>
      <BackupNudge />
      {settings.care && <CareCard settings={settings} onStart={onStart} active={active} />}

      {doneToday && (
        <div className="card good small" style={{ fontSize: 13 }}>Done for today{info.doneDayId ? ` — ${day(info.doneDayId).name} logged` : ''}. Rest up; here's what's next.</div>
      )}
      {ups > 0 && (
        <div className="card row">
          <IconUp />
          <div className="small" style={{ fontSize: 13, color: '#d5dae0' }}>{ups} {ups === 1 ? 'lift goes' : 'lifts go'} up today — you hit the top of the range last time.</div>
        </div>
      )}
      {plan.deferred.length > 0 && (
        <div className="card dashed small muted">Short on time: {plan.deferred.map((s) => exercise(s.exerciseId).name).join(', ')} moved to your next {t.group} day.</div>
      )}

      <button className="btn" onClick={() => navigate('/today/moves')}><IconGrid size={18} /> See all moves</button>

      <div className="scroll">
        {plan.blocks.map((b, i) =>
          b.items.length > 1 ? (
            <div key={i} className="superset-group">
              <span className="tag superset" style={{ alignSelf: 'flex-start' }}>Superset · {b.sets} rounds · back-to-back, rest after both</span>
              {b.items.map((s, j) => <ExerciseRow key={s.exerciseId} slot={s} settings={settings} progress={pmap[s.exerciseId]} restSec={b.restSec}
                restLabel={j < b.items.length - 1 ? `then ${exercise(b.items[j + 1].exerciseId).name.split(' (')[0]}, no rest` : `then ${fmtClock(b.restSec)} rest`} />)}
            </div>
          ) : (
            <ExerciseRow key={i} slot={b.items[0]} settings={settings} progress={pmap[b.items[0].exerciseId]} restSec={b.restSec} />
          ),
        )}
      </div>

      <button className="btn primary" onClick={start} disabled={starting}><IconPlay /> {active ? 'Resume workout' : 'Start workout'}</button>
    </main>
  )
}
