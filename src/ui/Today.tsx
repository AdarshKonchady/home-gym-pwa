import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db, saveBackup } from '../db'
import { hasGear, smallPlateTip } from '../domain/equipment'
import { cycleLabel } from '../domain/cycle'
import { formatLoad } from '../domain/equipment'
import { exercise } from '../domain/exercises'
import { initialState, onGrid } from '../domain/overload'
import { ARMS_LEGS_DAYS, CARE_PHASES, day, isArmsLegs, isExtraDay, isLegsDay, nextArmsLegs, ROTATION, tricepsLoad, WEEK_LABELS } from '../domain/program'
import { candidateFor, laterThisWeek, rotationFrom } from '../domain/focus'
import { fitSession } from '../domain/timefit'
import { planSets } from '../domain/timefit'
import { mondayOf } from '../domain/cycle'
import type { ProgressState, Settings, Slot } from '../domain/types'
import { Demo } from '../demo/Demo'
import { fmtClock, unlockAudio } from '../lib/device'
import { applyMorningCheck, carePhaseSuggestion, painLog, pendingMorningCheck, startSession, type ActiveSession } from '../session'
import { IconChevron, IconClock, IconGrid, IconPlay, IconUp } from './Icons'
import { LegLevelCard } from './LegLevels'
import { movePath } from './Learn'
import { MovesGrid } from './MovesGrid'
import { PlaceChip, PlaceSheet } from './Places'
import { goBack, historyIdx, navigate, withQuery } from '../lib/router'
import { clearUndo, dayLabel, effectiveWeek, pendingUndo, switchToday, todaysMinutes, undoSwitch, useToday, usePlan, useWeekVersion, type TodayInfo } from './plan'

export function ExerciseRow({ slot, settings, progress, restSec, restLabel }: { slot: Slot; settings: Settings; progress?: ProgressState; restSec: number; restLabel?: string }) {
  const ex = exercise(slot.exerciseId)
  const t = progress ?? initialState(slot, settings)
  const p = { ...t, load: onGrid(slot.exerciseId, settings, t.load) }
  const up = p.note?.startsWith('Up to the next weight') || p.note?.startsWith('Add weight')
  const tip = smallPlateTip(ex.load, settings, p.load)
  return (
    <button className="card tight ex-row row-btn" onClick={() => navigate(movePath(ex.id))} aria-label={`${ex.name}: how to do it`}>
      <div className="thumb"><Demo demo={ex.demo} ex={ex} still={0.35} label="" crop /></div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="name">{ex.name}</div>
        <div className="sub">{slot.sets} × {slot.repMin === slot.repMax ? slot.repMin : `${slot.repMin}–${slot.repMax}`}{ex.hold ? ' s' : ''}{ex.perSide ? ' each side' : ''} · {restLabel ?? `${fmtClock(restSec)} rest`}</div>
        {tip && <div className="small" style={{ color: 'var(--info)', marginTop: 2 }}>{tip}</div>}
      </div>
      <div className="load">
        <div>{formatLoad(ex.load, settings, p.load)}</div>
        {up ? <span className="tag up">↑ new weight</span> : p.note ? <span className="small muted" title={p.note}>{p.note.split(' — ')[0].replace('Same weight', 'same')}</span> : null}
      </div>
    </button>
  )
}

function MorningCheck({ check, settings }: { check: { sessionId: number }; settings: Settings }) {
  const [pain, setPain] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const note = pain == null ? '' : pain <= 3 ? 'Good — care weights keep progressing.' : pain <= 5 ? 'Noted — care weights hold next time.' : 'Noted — care weights go one step lighter. If this keeps up, see a physio.'
  return (
    <div className="card tight" style={{ display: 'flex', flexDirection: 'column', gap: 8, background: 'var(--bg)' }}>
      <div id="morning-q" style={{ fontSize: '1rem', fontWeight: 600 }}>How does the elbow feel this morning, after yesterday's care?</div>
      <div role="group" aria-labelledby="morning-q" style={{ display: 'grid', gridTemplateColumns: 'repeat(11, minmax(0, 1fr))', gap: 3 }}>
        {Array.from({ length: 11 }, (_, v) => (
          <button key={v} aria-pressed={pain === v} disabled={saving} onClick={async () => { setPain(v); setSaving(true); await applyMorningCheck(check.sessionId, v, settings) }}
            style={{ minHeight: 40, padding: 0, borderRadius: 8, fontWeight: 700, fontSize: '0.9375rem', border: pain === v ? '2px solid var(--accent)' : '1px solid var(--line)', background: v <= 3 ? 'var(--card)' : v <= 5 ? 'color-mix(in srgb, var(--rest) 10%, transparent)' : 'color-mix(in srgb, var(--danger) 12%, transparent)' }}>{v}</button>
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
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10, borderColor: 'color-mix(in srgb, var(--info) 45%, transparent)' }}>
      <div className="between">
        <h2>Triceps care</h2>
        <span className="small muted">{info?.week ?? 0}/{phase.perWeek} this week</span>
      </div>
      <button onClick={() => navigate('/care')} aria-label={`Care phase: ${phase.name}. Change phase`} style={{ background: 'none', border: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 6, textAlign: 'left' }}>
        <span style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 4, width: '100%' }} aria-hidden="true">
          {CARE_PHASES.map((p) => (
            <span key={p.id} style={{ textAlign: 'center', fontSize: '0.875rem', fontWeight: 600, padding: '6px 0', borderRadius: 8, background: p.id === phase.id ? 'var(--info)' : 'var(--bg)', color: p.id === phase.id ? 'var(--accent-ink)' : 'var(--muted)' }}>{p.name}</span>
          ))}
        </span>
        <span className="small muted">{phase.name}: {phase.what.charAt(0).toLowerCase() + phase.what.slice(1)} <span style={{ color: 'var(--info)' }}>Change ›</span></span>
      </button>
      {tip && <button className="card tight small" onClick={() => navigate('/care')} style={{ textAlign: 'left', borderColor: 'color-mix(in srgb, var(--accent) 45%, transparent)', color: 'var(--accent)' }}>{tip.why} Move to {CARE_PHASES.find((p) => p.id === tip.to)!.name} ›</button>}
      {info?.check && <MorningCheck check={info.check} settings={settings} />}
      {tonight && (
        <div className="card tight between" style={{ background: 'color-mix(in srgb, var(--info) 8%, transparent)', borderColor: 'color-mix(in srgb, var(--info) 35%, transparent)', gap: 10 }}>
          <span className="small"><strong style={{ display: 'block', fontSize: '1rem' }}>Foosball tonight</strong>Do the {warmMin}-minute warm-up before you play.</span>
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
      <div className="small" style={{ fontSize: '0.9375rem' }}>{msg || (state.last ? `Last backup ${Math.floor(days)} days ago.` : `${state.done} workouts and no backup yet.`)}</div>
      {!msg && <button className="btn accent-outline" style={{ minHeight: 40 }} onClick={async () => {
        const r = await saveBackup()
        if (r) setMsg(r === 'shared' ? 'Backup saved.' : 'Backup downloaded.')
      }}>Back up</button>}
    </div>
  )
}


type Kind = 'upper' | 'lower' | 'arms'
const kindOf = (id: string): Kind | null => (isArmsLegs(id) ? null : id === 'arms' ? 'arms' : day(id).group)

/** Upper | Legs | Arms: switch today's workout in one tap; the displaced day trades places with it. */
function FocusSwitch({ settings, info }: { settings: Settings; info: TodayInfo }) {
  useWeekVersion()
  const dow = new Date().getDay()
  const week = effectiveWeek(settings)
  const rot = rotationFrom(ROTATION, info.rotNext)
  const cur = kindOf(info.dayId)
  const pick = (k: Kind) => (k === 'arms' ? { id: 'arms', from: null } : candidateFor(k, week, dow, rot, day))
  const opts: { k: Kind; label: string }[] = [{ k: 'upper', label: 'Upper' }, { k: 'lower', label: 'Legs' }, { k: 'arms', label: 'Arms' }]
  const sub = (k: Kind) => {
    if (k === cur) return k === 'arms' ? '~30 min · extra' : day(info.dayId).name
    if (k === 'arms') return '~30 min · extra'
    const c = pick(k)
    return c.from != null && c.from !== dow ? `${day(c.id).name} · ${dayLabel(c.from)}` : day(c.id).name
  }
  return (
    <div className="seg focus-seg" role="group" aria-label="Today's workout">
      {opts.map((o) => (
        <button key={o.k} aria-pressed={o.k === cur} onClick={() => { const c = pick(o.k); if (c.id !== info.dayId) switchToday(settings, c.id) }}>
          <span>{o.label}</span>
          <span className="seg-sub">{sub(o.k)}</span>
        </button>
      ))}
    </div>
  )
}

/** One tap to the next of the three arms + legs days. */
function ArmsLegsButton({ settings, info }: { settings: Settings; info: TodayInfo }) {
  const last = useLiveQuery(async () => (await db.sessions.orderBy('startedAt').reverse().filter((x) => !!x.endedAt && isArmsLegs(x.dayId)).first())?.dayId ?? null, [])
  if (last === undefined || isArmsLegs(info.dayId)) return null
  const next = day(nextArmsLegs(last ?? undefined))
  return (
    <button className="card tight between row-btn" onClick={() => switchToday(settings, next.id)}>
      <span><strong>Arms + legs</strong><span className="small muted" style={{ display: 'block' }}>Bigger arms, legs every time · next: day {next.name.slice(-1)}</span></span>
      <span className="small" style={{ color: 'var(--accent)', flexShrink: 0 }}>Do this ›</span>
    </button>
  )
}

function UndoBar() {
  useWeekVersion()
  const msg = pendingUndo()
  if (!msg) return null
  return (
    <div className="card tight between small" role="status" style={{ borderColor: 'color-mix(in srgb, var(--rest) 40%, transparent)', gap: 8 }}>
      <span style={{ fontSize: '0.9375rem' }}>{msg}</span>
      <span className="row" style={{ gap: 4, flexShrink: 0 }}>
        <button className="btn ghost" style={{ minHeight: 40, color: 'var(--accent)' }} onClick={undoSwitch}>Undo</button>
        <button className="btn ghost" style={{ minHeight: 40, width: 40, padding: 0 }} aria-label="Dismiss" onClick={clearUndo}>×</button>
      </span>
    </div>
  )
}

/** Close the sheet with Back, then run `fn` on the screen underneath. */
function afterClose(fn: () => void) {
  if (historyIdx() >= 1) {
    window.addEventListener('popstate', () => setTimeout(fn, 0), { once: true })
    goBack('/')
  } else {
    navigate('/', { replace: true })
    fn()
  }
}

function FocusSheet({ settings, info, active, onStart }: { settings: Settings; info: TodayInfo; active: ActiveSession | null; onStart: (a: ActiveSession) => void }) {
  const last = useLiveQuery(async () => {
    const out: Record<string, number> = {}
    for (const s of await db.sessions.orderBy('startedAt').reverse().filter((x) => !!x.endedAt && !isExtraDay(x.dayId)).limit(8).toArray()) {
      const g = day(s.dayId).group
      out[g] ??= s.startedAt
    }
    return out
  }, [])
  const dow = new Date().getDay()
  const week = effectiveWeek(settings)
  const foosTonight = settings.foosballDays.includes(dow)
  const heaviest = Math.max(...ROTATION.map((id) => tricepsLoad(day(id))))
  const restedDays = (g: string) => (last?.[g] ? Math.floor((Date.now() - last[g]) / 86400000) : null)
  const when = (id: string) => {
    if (week[dow] === id) return 'Planned today'
    const d = laterThisWeek(dow).find((x) => week[x] === id)
    return d != null ? `Planned ${dayLabel(d)}` : 'Not planned again this week'
  }
  const choose = (id: string) => afterClose(() => { if (id !== info.dayId) switchToday(settings, id) })
  const warm = () => afterClose(async () => {
    if (active) { navigate('/workout'); return }
    unlockAudio()
    onStart(await startSession(fitSession(day('care-foosball'), 30), settings))
  })
  const rows = [...rotationFrom(ROTATION, info.rotNext), 'arms', ...ARMS_LEGS_DAYS.map((d) => d.id)]
  return (
    <>
      <div className="sheet-backdrop" onClick={() => goBack('/')} />
      <div role="dialog" aria-modal="true" aria-label="Today's workout" className="card sheet focus-sheet">
        <div className="between"><h2>Today's workout</h2><button className="btn ghost" style={{ minHeight: 40 }} onClick={() => goBack('/')}>Close</button></div>
        <div className="small muted">Pick any day. The day it replaces moves to its slot, so you still get all four this week.</div>
        {rows.map((id) => {
          const t = day(id)
          const g = isExtraDay(id) ? null : t.group
          const rested = g ? restedDays(g) : null
          const elbows = foosTonight && !isExtraDay(id) && tricepsLoad(t) >= heaviest
          return (
            <button key={id} className="card tight focus-row" aria-current={id === info.dayId ? 'true' : undefined} onClick={() => choose(id)}>
              <span style={{ minWidth: 0 }}>
                <strong>{t.name}</strong>
                <span className="small muted" style={{ display: 'block' }}>
                  {id === 'arms' ? 'Curls, raises and light triceps · ~30 min · doesn’t move your week on' : isArmsLegs(id) ? `${t.bias} · ~30 min · doesn’t move your week on` : `${t.bias} · ${when(id)}${rested != null ? ` · ${g === 'lower' ? 'legs' : 'upper body'} rested ${rested} ${rested === 1 ? 'day' : 'days'}` : ''}`}
                </span>
              </span>
              <span className="row" style={{ gap: 6, flexShrink: 0 }}>
                {isExtraDay(id) && <span className="tag superset">Extra</span>}
                {elbows && <span className="tag moved">Foosball tonight</span>}
                {id === info.dayId && <span className="tag added">Today</span>}
              </span>
            </button>
          )
        })}
        {settings.care && (
          <button className="card tight focus-row" onClick={warm}>
            <span><strong>Pre-foosball warm-up</strong><span className="small muted" style={{ display: 'block' }}>About {Math.round(fitSession(day('care-foosball'), 30).estimatedSec / 60)} min · starts now</span></span>
            <span className="tag superset">Care</span>
          </button>
        )}
      </div>
    </>
  )
}

type TodayProps = { settings: Settings; active: ActiveSession | null; onStart: (a: ActiveSession) => void; view: 'list' | 'moves'; focus?: string | null; sheet?: string | null }

export function Today(props: TodayProps) {
  const info = useToday(props.settings)
  if (!info) return <main className="screen" aria-busy="true" />
  return <TodayFor key={info.dayId} info={info} {...props} />
}

function TodayFor({ info, settings, active, onStart, view, focus, sheet }: TodayProps & { info: TodayInfo }) {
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
    clearUndo()
    onStart(await startSession(plan, settings))
  }

  const names = (xs: string[]) => xs.map((id) => exercise(id).name.split(' (')[0]).join(', ')
  const notes = [
    scheduled && !doneToday && plan.walkSec ? `Starts with a ${Math.round(plan.walkSec / 60)}-minute brisk walk on the treadmill, inside the warm-up time.` : '',
    plan.swapped?.length ? `To fit ${plan.targetMinutes} minutes, ${plan.swapped.map((x) => `${exercise(x.from).name} is ${exercise(x.to).name}`).join(' and ')} today. Two legs at once takes half the time.` : '',
    plan.deferred.length ? `Short on time: ${names(plan.deferred.map((x) => x.exerciseId))} ${plan.deferred.length === 1 ? 'comes' : 'come'} first in your next ${t.group === 'upper' ? 'upper' : 'legs'} workout, so every lift gets its turn.` : '',
  ].filter(Boolean)

  if (view === 'moves') {
    return (
      <MovesGrid title={`${t.name} moves`} subtitle={`${plan.blocks.reduce((n, b) => n + b.items.length, 0)} exercises · tap one to see it larger`} settings={settings} onClose={() => goBack('/')}
        focus={focus != null ? Number(focus) : null} onFocus={(i) => navigate(withQuery('focus', String(i)))} onUnfocus={() => goBack('/today/moves')}
        items={plan.blocks.flatMap((b) => b.items.map((s) => ({ slot: { ...s, restSec: b.restSec }, load: onGrid(s.exerciseId, settings, (pmap[s.exerciseId] ?? initialState(s, settings)).load), superset: b.items.length > 1 })))} />
    )
  }

  return (
    <main className="screen workout-today">
      <div>
        <div className="eyebrow">{scheduled ? dow : doneToday ? `${dow} · next workout` : `${dow} · rest day — next up`}</div>
        <div className="between" style={{ marginTop: 4 }}>
          <h1>{t.name}</h1>
          <button className="chip" onClick={() => navigate('/today/time')} aria-label={`Change session length, now about ${Math.round(plan.estimatedSec / 60)} minutes`}>
            <IconClock /> ~{Math.round(plan.estimatedSec / 60)} min <IconChevron />
          </button>
        </div>
        <div className="between" style={{ marginTop: 4 }}>
          <div className="eyebrow">{plan.blocks.reduce((n, b) => n + b.items.length, 0)} exercises · {planSets(plan)} sets · {t.bias}</div>
          {!active && <button className="link-btn" onClick={() => navigate(withQuery('sheet', 'focus'))}>Other days ›</button>}
        </div>
        {plan.cycle && <div className="small" style={{ marginTop: 4, color: plan.cycle.deload ? 'var(--info)' : 'var(--muted)' }}>{cycleLabel(plan.cycle)}</div>}
      </div>
      {!active && <PlaceChip settings={settings} />}
      {!active && !doneToday && <FocusSwitch settings={settings} info={info} />}
      {!active && isLegsDay(dayId) && <LegLevelCard dayId={dayId} settings={settings} />}
      {!active && <UndoBar />}
      <BackupNudge />
      {careFirst && <CareCard settings={settings} onStart={onStart} active={active} />}

      {doneToday && (
        <div className="card good small" style={{ fontSize: '0.9375rem' }}>Done for today{info.doneDayId ? ` — ${day(info.doneDayId).name} logged` : ''}. Rest up; here's what's next.</div>
      )}
      {ups > 0 && (
        <div className="card row">
          <IconUp />
          <div className="small" style={{ fontSize: '0.9375rem', color: 'var(--text-2)' }}>{ups} {ups === 1 ? 'lift goes' : 'lifts go'} up today — you hit the top of the range last time.</div>
        </div>
      )}
      {repsFirst.length > 0 && (
        <div className="card small" style={{ fontSize: '0.9375rem', color: 'var(--text-2)' }}>
          <strong>Reps first, then weight.</strong> {repsFirst.map((s) => exercise(s.exerciseId).name.split(' (')[0]).join(', ')}: the next weight is a big jump, so the rep target climbs (up to 25) before it goes up.
        </div>
      )}
      {!scheduled && !doneToday && !active && hasGear(settings, 'treadmill') && (
        <div className="card small muted">Rest day: an easy 20–30 minute walk on the treadmill helps recovery if you feel like it. Keep the pace easy enough to talk.</div>
      )}
      {notes.length > 0 && <div className="card small muted" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>{notes.map((n) => <div key={n}>{n}</div>)}</div>}

      <div className="row two-btns">
        <button className="btn" onClick={() => navigate('/today/moves')}><IconGrid size={18} /> See all moves</button>
        <button className="btn" onClick={() => navigate('/moves')}>Learn the moves</button>
      </div>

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

      {!active && !doneToday && <ArmsLegsButton settings={settings} info={info} />}
      <button className="btn primary start-btn" onClick={start} disabled={starting}><IconPlay /> {active ? 'Resume workout' : 'Start workout'}</button>
      {settings.care && !careFirst && <CareCard settings={settings} onStart={onStart} active={active} />}
      {sheet === 'place' && !active && <PlaceSheet settings={settings} />}
      {sheet === 'focus' && !active && <FocusSheet settings={settings} info={info} active={active} onStart={onStart} />}
    </main>
  )
}
