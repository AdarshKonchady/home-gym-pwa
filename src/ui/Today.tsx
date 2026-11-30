import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db, saveBackup } from '../db'
import { smallPlateTip } from '../domain/equipment'
import { cycleLabel } from '../domain/cycle'
import { formatLoad } from '../domain/equipment'
import { exercise } from '../domain/exercises'
import { initialState } from '../domain/overload'
import { CARE_PHASES, day, WEEK_LABELS } from '../domain/program'
import { fitSession } from '../domain/timefit'
import { planSets } from '../domain/timefit'
import { mondayOf } from '../domain/cycle'
import type { ProgressState, Settings, Slot } from '../domain/types'
import { Demo } from '../demo/Demo'
import { fmtClock, unlockAudio } from '../lib/device'
import { applyMorningCheck, carePhaseSuggestion, painLog, pendingMorningCheck, startSession, type ActiveSession } from '../session'
import { IconChevron, IconClock, IconGrid, IconPlay, IconUp } from './Icons'
import { MovesGrid } from './MovesGrid'
import { goBack, navigate, withQuery } from '../lib/router'
import { todaysMinutes, useToday, usePlan, type TodayInfo } from './plan'

export function ExerciseRow({ slot, settings, progress, restSec, restLabel }: { slot: Slot; settings: Settings; progress?: ProgressState; restSec: number; restLabel?: string }) {
  const ex = exercise(slot.exerciseId)
  const p = progress ?? initialState(slot, settings)
  const up = p.note?.startsWith('Up to the next weight') || p.note?.startsWith('Add weight')
  const tip = smallPlateTip(ex.load, settings, p.load)
  return (
    <div className="card tight ex-row">
      <div className="thumb"><Demo demo={ex.demo} still={0.35} label="" crop /></div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="name">{ex.name}</div>
        <div className="sub">{slot.sets} × {slot.repMin === slot.repMax ? slot.repMin : `${slot.repMin}–${slot.repMax}`}{ex.hold ? ' s' : ''}{ex.perSide ? ' each side' : ''} · {restLabel ?? `${fmtClock(restSec)} rest`}</div>
        {tip && <div className="small" style={{ color: 'var(--info)', marginTop: 2 }}>{tip}</div>}
      </div>
      <div className="load">
        <div>{formatLoad(ex.load, settings, p.load)}</div>
        {up ? <span className="tag up">↑ new weight</span> : p.note ? <span className="small muted" title={p.note}>{p.note.split(' — ')[0].replace('Same weight', 'same')}</span> : null}
      </div>
    </div>
  )
}

function MorningCheck({ check, settings }: { check: { sessionId: number }; settings: Settings }) {
  const [pain, setPain] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const note = pain == null ? '' : pain <= 3 ? 'Good — care weights keep progressing.' : pain <= 5 ? 'Noted — care weights hold next time.' : 'Noted — care weights go one step lighter. If this keeps up, see a physio.'
  return (
    <div className="card tight" style={{ display: 'flex', flexDirection: 'column', gap: 8, background: 'var(--bg)' }}>
      <div id="morning-q" style={{ fontSize: 14, fontWeight: 600 }}>How does the elbow feel this morning, after yesterday's care?</div>
      <div role="group" aria-labelledby="morning-q" style={{ display: 'grid', gridTemplateColumns: 'repeat(11, minmax(0, 1fr))', gap: 3 }}>
        {Array.from({ length: 11 }, (_, v) => (
          <button key={v} aria-pressed={pain === v} disabled={saving} onClick={async () => { setPain(v); setSaving(true); await applyMorningCheck(check.sessionId, v, settings) }}
            style={{ minHeight: 40, padding: 0, borderRadius: 8, fontWeight: 700, fontSize: 13, border: pain === v ? '2px solid var(--accent)' : '1px solid var(--line)', background: v <= 3 ? 'var(--card)' : v <= 5 ? 'rgba(255,159,69,0.10)' : 'rgba(255,107,107,0.12)' }}>{v}</button>
        ))}
      </div>
      <div className="small muted" role="status">{note || '0–3 keep progressing · 4–5 hold · 6+ one step lighter'}</div>
    </div>
  )
}

function CareCard({ settings, onStart, active }: { settings: Settings; onStart: (a: ActiveSession) => void; active: ActiveSession | null }) {
  const info = useLiveQuery(async () => {
    const since = mondayOf(Date.now())
    const week = await db.sessions.filter((x) => x.dayId === 'care-triceps' && !!x.endedAt && x.startedAt >= since).count()
    const log = await painLog()
    return { week, log, check: await pendingMorningCheck() }
  }, [])
  const [busy, setBusy] = useState(false)
  const start = async (id: 'care-triceps' | 'care-foosball') => {
    if (active) { navigate('/workout'); return }
    unlockAudio()
    setBusy(true)
    onStart(await startSession(fitSession(day(id), 30), settings))
  }
  const phase = CARE_PHASES.find((p) => p.id === settings.carePhase) ?? CARE_PHASES[0]
  const careMin = Math.round(fitSession(day('care-triceps'), 30).estimatedSec / 60)
  const warmMin = Math.round(fitSession(day('care-foosball'), 30).estimatedSec / 60)
  const pains = (info?.log ?? []).filter((p) => p.dayId === 'care-triceps')
  const last = pains[pains.length - 1]
  const flag = pains.slice(-2).filter((p) => p.pain >= 6).length >= 2
  const tip = info ? carePhaseSuggestion(settings.carePhase, settings.carePhaseSince, info.log) : null
  const tonight = settings.foosballDays.includes(new Date().getDay())
  const moves = day('care-triceps').slots.map((x) => exercise(x.exerciseId).name.split(' (')[0].toLowerCase())
  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10, borderColor: 'rgba(142,197,255,0.45)' }}>
      <div className="between">
        <h2>Triceps care</h2>
        <span className="small muted">{info?.week ?? 0}/{phase.perWeek} this week</span>
      </div>
      <button onClick={() => navigate('/care')} aria-label={`Care phase: ${phase.name}. Change phase`} style={{ background: 'none', border: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 6, textAlign: 'left' }}>
        <span style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 4, width: '100%' }} aria-hidden="true">
          {CARE_PHASES.map((p) => (
            <span key={p.id} style={{ textAlign: 'center', fontSize: 12, fontWeight: 600, padding: '6px 0', borderRadius: 8, background: p.id === phase.id ? 'var(--info)' : 'var(--bg)', color: p.id === phase.id ? 'var(--accent-ink)' : 'var(--muted)' }}>{p.name}</span>
          ))}
        </span>
        <span className="small muted">{phase.name}: {phase.what.charAt(0).toLowerCase() + phase.what.slice(1)} <span style={{ color: 'var(--info)' }}>Change ›</span></span>
      </button>
      {tip && <button className="card tight small" onClick={() => navigate('/care')} style={{ textAlign: 'left', borderColor: 'rgba(200,242,90,0.45)', color: 'var(--accent)' }}>{tip.why} Move to {CARE_PHASES.find((p) => p.id === tip.to)!.name} ›</button>}
      {info?.check && <MorningCheck check={info.check} settings={settings} />}
      {tonight && (
        <div className="card tight between" style={{ background: 'rgba(142,197,255,0.08)', borderColor: 'rgba(142,197,255,0.35)', gap: 10 }}>
          <span className="small"><strong style={{ display: 'block', fontSize: 14 }}>Foosball tonight</strong>Do the {warmMin}-minute warm-up before you play.</span>
          <button className="btn" style={{ minHeight: 44, flexShrink: 0 }} disabled={busy} onClick={() => start('care-foosball')}>Warm up</button>
        </div>
      )}
      <div className="small muted">~{careMin} min · {moves.join(', ')}.{last ? ` Last pain: ${last.pain}/10${last.when === 'morning' ? ' (next morning)' : ''}.` : ''}</div>
      {flag && <div className="small" style={{ color: 'var(--rest)' }}>Pain was 6+ twice in a row. Keep the weights light and get it checked by a physio.</div>}
      <div className="row">
        <button className="btn accent-outline" style={{ flex: 1.2 }} disabled={busy} onClick={() => start('care-triceps')}>Start care</button>
        {!tonight && <button className="btn" style={{ flex: 1 }} disabled={busy} onClick={() => start('care-foosball')}>Pre-foosball · {warmMin} min</button>}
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
  const info = useToday(props.settings)
  if (!info) return <main className="screen" aria-busy="true" />
  return <TodayFor key={info.dayId} info={info} {...props} />
}

function TodayFor({ info, settings, active, onStart, view, focus }: TodayProps & { info: TodayInfo }) {
  const { dayId, scheduled, doneToday } = info
  const minutes = todaysMinutes(settings.defaultMinutes)
  const plan = usePlan(dayId, minutes, settings)
  const t = day(dayId)
  const progress = useLiveQuery(() => db.progress.toArray(), []) ?? []
  const pmap = Object.fromEntries(progress.map((p) => [p.exerciseId, p]))
  const ups = plan.blocks.flatMap((b) => b.items).filter((s) => /^(Up to the next weight|Add weight)/.test(pmap[s.exerciseId]?.note ?? '')).length
  const repsFirst = plan.blocks.flatMap((b) => b.items).filter((s) => pmap[s.exerciseId]?.note?.startsWith('Reps first'))
  const dow = WEEK_LABELS.find(([d]) => d === new Date().getDay())?.[1]
  const [starting, setStarting] = useState(false)
  // on a gym day the workout comes first; on rest days and game nights, care does
  const careFirst = settings.care && (!scheduled || doneToday || settings.foosballDays.includes(new Date().getDay()))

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
      {careFirst && <CareCard settings={settings} onStart={onStart} active={active} />}

      {doneToday && (
        <div className="card good small" style={{ fontSize: 13 }}>Done for today{info.doneDayId ? ` — ${day(info.doneDayId).name} logged` : ''}. Rest up; here's what's next.</div>
      )}
      {ups > 0 && (
        <div className="card row">
          <IconUp />
          <div className="small" style={{ fontSize: 13, color: '#d5dae0' }}>{ups} {ups === 1 ? 'lift goes' : 'lifts go'} up today — you hit the top of the range last time.</div>
        </div>
      )}
      {repsFirst.length > 0 && (
        <div className="card small" style={{ fontSize: 13, color: '#d5dae0' }}>
          <strong>Reps first, then weight.</strong> {repsFirst.map((s) => exercise(s.exerciseId).name.split(' (')[0]).join(', ')}: the next weight is a big jump, so the rep target climbs (up to 25) before it goes up.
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
      {settings.care && !careFirst && <CareCard settings={settings} onStart={onStart} active={active} />}
    </main>
  )
}
