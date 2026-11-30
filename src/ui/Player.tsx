import React, { useEffect, useRef, useState } from 'react'
import { calibrate } from '../domain/calibrate'
import { effectiveLoad, formatLoad, setupHint, snapLoad, stepDown, stepUp, swapFits } from '../domain/equipment'
import { exercise, hasExercise } from '../domain/exercises'
import { day, isCareDay } from '../domain/program'
import type { Settings, Slot } from '../domain/types'
import { Demo } from '../demo/Demo'
import { beep, buzz, fmtClock, useNow, useWakeLock } from '../lib/device'
import { numberWord, say, spokenLoad, stopSpeaking } from '../lib/voice'
import { abandonSession, canReorder, doNext, finishSession, type ActiveSession, type Step } from '../session'
import { IconCheck, IconClose, IconGrid, IconSwap } from './Icons'
import { goBack, goBackTo, navigate, withQuery } from '../lib/router'
import { MovesGrid, type MoveItem } from './MovesGrid'

const saved = new Set<number>()

const SLOW = [3, 1, 1] // lower, pause, lift (s)
const FAST = [1, 0, 1] // fast reps for rollover speed

type WorkStep = Extract<Step, { kind: 'work' }>
type WarmStep = Extract<Step, { kind: 'warmup' }>

function nextWork(a: ActiveSession, from: number): WorkStep | WarmStep | null {
  for (let i = from; i < a.steps.length; i++) { const s = a.steps[i]; if (s.kind !== 'rest') return s }
  return null
}

/** Plain words for a warm-up's share of the working weight, from the weight actually set up. */
export function shareWords(r: number): string {
  if (r < 0.42) return 'a third'
  if (r < 0.58) return 'half'
  if (r < 0.71) return 'two-thirds'
  if (r < 0.88) return 'three-quarters'
  return 'the same'
}

const warmLoad = (a: ActiveSession, st: WarmStep, settings: Settings) => {
  const ex = exercise(st.slot.exerciseId)
  return snapLoad(ex.load, settings, (a.loads[ex.id] ?? ex.startLoad) * st.pct)
}

export function Player({ active: a, setActive, settings, view, sheet, focus }: {
  active: ActiveSession; setActive: (a: ActiveSession | null) => void; settings: Settings
  view: 'run' | 'moves' | 'done'; sheet: string | null; focus: string | null
}) {
  useWakeLock(view !== 'done')
  const step = a.steps[a.idx]

  const finish = (next: ActiveSession, replace: boolean) => {
    setActive({ ...next, finished: true, restEndsAt: null })
    navigate('/workout/done', { replace })
  }
  const advance = (next: ActiveSession) => {
    const i = next.idx + 1
    if (i >= next.steps.length) { finish({ ...next, idx: next.steps.length - 1 }, true); return }
    const s = next.steps[i]
    setActive({ ...next, idx: i, restEndsAt: s.kind === 'rest' ? Date.now() + s.sec * 1000 : null })
  }
  /** Leave the workout and land on the screen it was started from, without workout screens left in "back". */
  const exit = () => {
    const to = a.startIdx ?? 0
    setActive(null)
    goBackTo(to)
  }

  if (view === 'done') return <Summary a={a} settings={settings} onDone={exit} />
  if (view === 'moves') return <SessionMoves a={a} settings={settings} setActive={setActive} focus={focus} />

  const confirmEnd = sheet === 'end'
  return (
    <main className="screen" style={{ gap: 10 }}>
      <Header a={a} onClose={() => navigate(withQuery('sheet', 'end'))} onMoves={() => navigate('/workout/moves')} />
      {step.kind === 'work'
        ? <Work key={a.idx} a={a} step={step} settings={settings} setActive={setActive} onDone={advance} />
        : step.kind === 'warmup'
          ? <Warmup key={a.idx} a={a} step={step} settings={settings} onDone={() => advance(a)} />
          : <Rest key={a.idx} a={a} step={step} settings={settings} setActive={setActive} onDone={() => advance(a)} />}
      {confirmEnd && (
        <>
          <div className="sheet-backdrop" onClick={() => goBack('/workout')} />
          <div role="dialog" aria-modal="true" aria-label="End workout" className="card sheet" style={{ position: 'fixed', left: 16, right: 16, bottom: 24, zIndex: 30, maxWidth: 448, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <h2>End workout?</h2>
            <div className="small muted">{a.logs.length} sets logged so far. Tip: the back button keeps the workout running in the background.</div>
            <button className="btn primary" onClick={() => finish(a, true)} disabled={a.logs.length === 0}>Finish and save</button>
            <button className="btn danger" onClick={async () => { await abandonSession(a); exit() }}>Discard workout</button>
            <button className="btn ghost" onClick={() => goBack('/workout')}>Keep going</button>
          </div>
        </>
      )}
    </main>
  )
}

/** Taps landing in the first moments of a new screen are ignored, so a double tap can't skip the next step. */
function useArmed(ms = 700) {
  const [armed, setArmed] = useState(false)
  useEffect(() => { const id = setTimeout(() => setArmed(true), ms); return () => clearTimeout(id) }, [ms])
  return armed
}

/** The one primary action of each workout screen, always in the same spot at the bottom. */
function ActionBar({ label, onClick, icon, secondary }: { label: string; onClick: () => void; icon?: React.ReactNode; secondary?: React.ReactNode }) {
  const armed = useArmed()
  return (
    <div className="action-bar">
      {secondary && <div className="row" style={{ justifyContent: 'center', marginBottom: 10 }}>{secondary}</div>}
      <button className="btn primary" style={{ width: '100%', opacity: armed ? 1 : 0.6, transition: 'opacity .2s' }} onClick={() => armed && onClick()} aria-disabled={!armed}>{icon}{label}</button>
    </div>
  )
}

function SessionMoves({ a, settings, setActive, focus }: { a: ActiveSession; settings: Settings; setActive: (a: ActiveSession) => void; focus: string | null }) {
  const onClose = () => goBack('/workout')
  const reorder = canReorder(a)
  const lastWorkIdx = (b: number) => a.steps.reduce((m, s, i) => (s.kind === 'work' && s.block === b ? i : m), -1)
  const cur = nextWork(a, a.idx)?.block
  const items: MoveItem[] = a.plan.blocks.flatMap((b, bi) => {
    const done = lastWorkIdx(bi) < a.idx
    const status: MoveItem['status'] = done ? 'done' : bi === cur ? 'now' : 'todo'
    return b.items.map((s) => ({
      slot: { ...s, restSec: b.restSec }, load: a.loads[s.exerciseId], status, superset: b.items.length > 1,
      onDoNext: reorder && status === 'todo' ? () => { setActive(doNext(a, bi)); goBack('/workout', focus != null ? 2 : 1) } : undefined,
    }))
  })
  return (
    <MovesGrid title="Today's moves" settings={settings} onClose={onClose} items={items}
      focus={focus != null ? Number(focus) : null} onFocus={(i) => navigate(withQuery('focus', String(i)))} onUnfocus={() => goBack('/workout/moves')}
      subtitle={reorder ? 'Tap “Do next” to change the order. Main lifts are best done first.' : 'Finish this exercise’s sets to change the order.'} />
  )
}

function Header({ a, onClose, onMoves }: { a: ActiveSession; onClose: () => void; onMoves: () => void }) {
  const now = useNow(1000)
  const total = a.plan.blocks.length
  const cur = Math.min(total - 1, nextWork(a, a.idx)?.block ?? total - 1)
  return (
    <>
      <div className="between">
        <button className="btn icon" onClick={onClose} aria-label="End workout"><IconClose /></button>
        <div style={{ textAlign: 'center' }}>
          <div className="small muted">{day(a.plan.dayId).name} · block {cur + 1} of {total}</div>
          <div style={{ fontSize: 14, fontWeight: 600, marginTop: 2 }}>{fmtClock((now - a.startedAt) / 1000)} elapsed</div>
        </div>
        <button className="btn icon" onClick={onMoves} aria-label="All moves and order"><IconGrid /></button>
      </div>
      <div className="row" style={{ gap: 4 }} aria-hidden="true">
        {a.plan.blocks.map((_, i) => <div key={i} style={{ flex: 1, height: 4, borderRadius: 2, background: i <= cur ? 'var(--accent)' : 'var(--line)' }} />)}
      </div>
    </>
  )
}

function Work({ a, step, settings, setActive, onDone }: { a: ActiveSession; step: WorkStep; settings: Settings; setActive: (a: ActiveSession) => void; onDone: (a: ActiveSession) => void }) {
  const ex = exercise(step.slot.exerciseId)
  const goal = a.goals[ex.id]?.[step.round] ?? step.slot.repMin
  const deload = !!a.plan.cycle?.deload
  const hold = !!ex.hold
  // an isometric press is held; a timed move like wrist circles just keeps going
  const press = hold && ex.primary.includes('triceps')
  const careSession = isCareDay(a.plan.dayId)
  const gentle = settings.care && !careSession && ex.primary.includes('triceps')
  const [reps, setReps] = useState(goal)
  const [rir, setRir] = useState(deload || hold ? 3 : gentle ? 2 : 1)
  const [started] = useState(() => Date.now())
  const [swapOpen, setSwapOpen] = useState(false)
  const now = useNow(200)
  const load = a.loads[ex.id]
  const elapsed = (now - started) / 1000
  const TEMPO = ex.fast ? FAST : SLOW
  const REP_SEC = TEMPO.reduce((x, y) => x + y, 0)
  const expected = hold ? goal : goal * REP_SEC
  const inRep = elapsed % REP_SEC
  const cue = hold
    ? (elapsed < goal ? `${press ? 'Hold' : 'Keep going'}… ${Math.ceil(goal - elapsed)}` : press ? 'Release' : 'Stop')
    : ex.fast ? (inRep < TEMPO[0] ? 'Lower' : 'Snap') : inRep < TEMPO[0] ? `Lower… ${Math.ceil(TEMPO[0] - inRep)}` : inRep < TEMPO[0] + TEMPO[1] ? 'Pause' : 'Lift'
  const lastCue = useRef('')
  const repNow = Math.floor(elapsed / REP_SEC) + 1
  const lastRep = useRef(0)
  useEffect(() => {
    if (press) say(`Hold. Set ${numberWord(step.round + 1)} of ${numberWord(step.rounds)}. Press at about seventy percent for ${numberWord(goal)} seconds.`)
    else if (hold) say(`${ex.name}. ${numberWord(goal)} seconds.`)
    else say(`${ex.name.split(' (')[0]}. Set ${numberWord(step.round + 1)} of ${numberWord(step.rounds)}. ${spokenLoad(formatLoad(ex.load, settings, a.loads[ex.id]))}, ${numberWord(goal)} reps.`)
    // announce once per set
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    const phase = cue.split('…')[0]
    if (hold) {
      if ((phase === 'Release' || phase === 'Stop') && lastCue.current !== phase) { if (settings.sound) beep(1046, 300, 0.3); buzz(200); say(phase) }
    } else if (settings.sound && phase !== lastCue.current && elapsed < expected + 2) beep(phase === 'Lift' || phase === 'Snap' ? 990 : 660, 70, 0.15)
    lastCue.current = phase
  }, [cue, settings.sound, elapsed, expected, hold])
  useEffect(() => {
    if (!hold || goal < 20) return
    const left = Math.ceil(goal - elapsed)
    if (left === 10 && lastRep.current !== -10) { lastRep.current = -10; say('Ten seconds') }
  }, [hold, goal, elapsed])
  useEffect(() => {
    // count reps out loud after the intro has had time to finish
    if (hold || elapsed < 4 || repNow === lastRep.current || repNow > goal + 1) return
    lastRep.current = repNow
    if (repNow === goal) say('Last rep', { interrupt: true })
    else if (repNow > goal) say('Finish the set')
    else say(numberWord(repNow))
  }, [repNow, elapsed, goal, hold])
  const done = a.logs.filter((l) => l.exerciseId === ex.id)

  const setLoad = (v: number) => setActive({ ...a, loads: { ...a.loads, [ex.id]: v } })
  const logSet = () => {
    let next: ActiveSession = { ...a, notice: undefined, logs: [...a.logs, { sessionId: a.sessionId, exerciseId: ex.id, setIndex: step.round, load, reps, rir, at: Date.now() }] }
    const moreSets = step.round < step.rounds - 1
    if (moreSets && !deload && (a.calibrating ?? []).includes(ex.id)) {
      const c = calibrate(load, step.slot, reps, rir, settings)
      if (c.load !== load) next = { ...next, loads: { ...next.loads, [ex.id]: c.load }, notice: `${c.note}: ${formatLoad(ex.load, settings, c.load)}` }
      else if (c.note) next = { ...next, notice: c.note }
    }
    onDone(next)
  }
  const swaps = ex.swaps.filter((id) => hasExercise(id) && swapFits(ex, exercise(id), settings, load ?? ex.startLoad))
  const swap = (toId: string) => {
    const to = exercise(toId)
    const replace = (s: Slot): Slot => (s.exerciseId === ex.id ? { ...s, exerciseId: toId } : s)
    const steps = a.steps.map((s, i) => (i >= a.idx && s.kind === 'work' && s.slot.exerciseId === ex.id ? { ...s, slot: replace(s.slot) } : s))
    const blocks = a.plan.blocks.map((b) => ({ ...b, items: b.items.map(replace) }))
    setActive({ ...a, steps, plan: { ...a.plan, blocks }, loads: { ...a.loads, [toId]: to.load === ex.load ? Math.min(to.startLoad, a.loads[ex.id] ?? to.startLoad) : snapLoad(to.load, settings, to.startLoad) }, goals: { ...a.goals, [toId]: a.goals[ex.id] ?? [] } })
    setSwapOpen(false)
  }

  return (
    <>
      <div className="demo">
        <Demo demo={ex.demo} ex={ex} detail label={`Animated demo: ${ex.name}`} />
        <div className="small muted" style={{ position: 'absolute', left: 10, top: 10, background: 'var(--bg)', borderRadius: 6, padding: '3px 8px' }}>{hold ? (press ? `${goal} s hold` : `${goal} s`) : `${step.slot.repMin === step.slot.repMax ? step.slot.repMin : `${step.slot.repMin}–${step.slot.repMax}`} reps${ex.perSide ? ' each side' : ''}`}</div>
        {deload && <div className="small" style={{ position: 'absolute', right: 10, top: 10, background: 'var(--bg)', color: 'var(--info)', borderRadius: 6, padding: '3px 8px' }}>Deload · stop with 3–4 left</div>}
        {gentle && <div className="small" style={{ position: 'absolute', right: 10, bottom: 46, background: 'var(--bg)', color: 'var(--info)', borderRadius: 6, padding: '3px 8px' }}>Triceps care · stop with 2+ left</div>}
        {!deload && (a.calibrating ?? []).includes(ex.id) && <div className="small" style={{ position: 'absolute', right: 10, top: 10, background: 'var(--bg)', color: 'var(--rest)', borderRadius: 6, padding: '3px 8px' }}>First sessions · weight adjusts between sets</div>}
      </div>
      <div className="between">
        <div style={{ minWidth: 0 }}>
          <h1 style={{ fontSize: 24 }}>{ex.name}</h1>
          <div className="small muted" style={{ marginTop: 2 }}>{ex.cues.slice(0, 2).join(' · ')}</div>
        </div>
        {swaps.length > 0 && <button className="btn icon" onClick={() => setSwapOpen((x) => !x)} aria-label="Swap exercise" aria-expanded={swapOpen}><IconSwap /></button>}
      </div>
      {swapOpen && (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div className="small muted">Swap for the rest of today (same muscles):</div>
          {swaps.map((id) => <button key={id} className="btn" onClick={() => swap(id)}>{exercise(id).name}</button>)}
        </div>
      )}

      <div className="row" style={{ gap: 6 }}>
        {Array.from({ length: step.rounds }, (_, i) => {
          const log = done.find((l) => l.setIndex === i)
          const cur = i === step.round
          return (
            <div key={i} className="card tight" style={{ flex: 1, textAlign: 'center', padding: '6px 4px', ...(cur ? { border: '2px solid var(--accent)', background: 'rgba(200,242,90,0.12)' } : log ? {} : { background: 'transparent', borderStyle: 'dashed' }) }}>
              <div className="small" style={{ color: cur ? 'var(--accent)' : 'var(--muted)' }}>Set {i + 1}{cur ? ' · now' : ''}</div>
              <div style={{ fontSize: 13, fontWeight: 600, marginTop: 2 }}>{log ? `${log.reps} ✓` : cur ? `${goal}` : '—'}</div>
            </div>
          )
        })}
      </div>

      <div className="card between" style={{ gap: 12 }}>
        <div className="ring" style={{ width: 84, height: 84, background: `conic-gradient(var(--accent) 0 ${Math.min(100, (elapsed / expected) * 100)}%, var(--line) 0 100%)` }}>
          <div style={{ width: 70, height: 70 }}>
            <div className="big-num" style={{ fontSize: 22 }}>{fmtClock(elapsed)}</div>
            <div className="small muted" style={{ fontSize: 10.5 }}>of ~{fmtClock(expected)}</div>
          </div>
        </div>
        <div style={{ flex: 1 }}>
          <div className="small muted">{hold ? (press ? `Hold ${goal} s at about 70% effort` : `${goal} s at an easy pace`) : `${ex.fast ? 'Fast and light' : 'Tempo 3-1-1'} · rep ${Math.min(goal, Math.floor(elapsed / REP_SEC) + 1)}`}</div>
          <div className="big-num" style={{ fontSize: 26, color: 'var(--accent)', marginTop: 2 }}>{elapsed < expected + 1 ? cue : 'Finish set'}</div>
        </div>
      </div>

      {!hold && <div className="between">
        <div className="stepper" style={{ flex: 1 }}>
          <button onClick={() => setLoad(stepDown(ex.load, settings, load))} aria-label="Lighter" disabled={ex.load === 'bodyweight' || stepDown(ex.load, settings, load) >= load}>−</button>
          <div className="val" style={{ fontSize: 16 }}>{formatLoad(ex.load, settings, load)}</div>
          <button onClick={() => setLoad(stepUp(ex.load, settings, load))} aria-label="Heavier" disabled={ex.load === 'bodyweight' || stepUp(ex.load, settings, load) <= load}>+</button>
        </div>
      </div>}
      {ex.load === 'bodyweight-plus' && load > 0 && <div className="card tight small" style={{ color: 'var(--info)' }}>{setupHint(ex.load, settings, load, ex)}.</div>}

      <div className="row" style={{ alignItems: 'flex-end' }}>
        <div style={{ flex: 1 }}>
          <div className="small muted" style={{ marginBottom: 6 }}>{hold ? (press ? 'Seconds held' : 'Seconds') : 'Reps'}</div>
          <div className="stepper">
            <button onClick={() => setReps((r) => Math.max(0, r - (hold ? 5 : 1)))} aria-label={hold ? 'Fewer seconds' : 'Fewer reps'}>−</button>
            <span className="val">{reps}</span>
            <button onClick={() => setReps((r) => r + (hold ? 5 : 1))} aria-label={hold ? 'More seconds' : 'More reps'}>+</button>
          </div>
        </div>
        {!hold && <div style={{ flex: 1.3 }}>
          <div className="small muted" style={{ marginBottom: 6 }} id="rir-label">Reps left in tank</div>
          <div className="pills" role="group" aria-labelledby="rir-label">
            {[0, 1, 2, 3].map((v) => <button key={v} aria-pressed={rir === v} onClick={() => setRir(v)}>{v === 3 ? '3+' : v}</button>)}
          </div>
        </div>}
      </div>

      <ActionBar label="Set done" icon={<IconCheck />} onClick={logSet} />
    </>
  )
}

/** The set just logged, with a quick fix for a mis-tap. */
function LoggedSet({ a, setActive, settings }: { a: ActiveSession; setActive: (a: ActiveSession) => void; settings: Settings }) {
  const [editing, setEditing] = useState(false)
  const last = a.logs[a.logs.length - 1]
  const ex = exercise(last.exerciseId)
  const patch = (p: Partial<typeof last>) => setActive({ ...a, logs: [...a.logs.slice(0, -1), { ...last, ...p }] })
  return (
    <div className="card tight" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div className="between">
        <span className="small muted" style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Logged · {ex.name.split(' (')[0]}</span>
        <button className="row" onClick={() => setEditing((x) => !x)} aria-expanded={editing} style={{ background: 'none', border: 0, padding: 0, minHeight: 32, gap: 6 }}>
          <span style={{ fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap' }}>{formatLoad(ex.load, settings, last.load)} × {last.reps} · {last.rir === 3 ? '3+' : last.rir} left</span>
          <span className="small" style={{ color: 'var(--accent)' }}>{editing ? 'Done' : 'Edit'}</span>
        </button>
      </div>
      {editing && (
        <div className="row" style={{ alignItems: 'flex-end' }}>
          <div className="stepper" style={{ flex: 1 }}>
            <button onClick={() => patch({ reps: Math.max(0, last.reps - 1) })} aria-label="Fewer reps logged">−</button>
            <span className="val">{last.reps}</span>
            <button onClick={() => patch({ reps: last.reps + 1 })} aria-label="More reps logged">+</button>
          </div>
          <div className="pills" style={{ flex: 1.3 }} role="group" aria-label="Reps left in tank">
            {[0, 1, 2, 3].map((v) => <button key={v} aria-pressed={last.rir === v} onClick={() => patch({ rir: v })}>{v === 3 ? '3+' : v}</button>)}
          </div>
        </div>
      )}
    </div>
  )
}

function Warmup({ a, step, settings, onDone }: { a: ActiveSession; step: WarmStep; settings: Settings; onDone: () => void }) {
  const ex = exercise(step.slot.exerciseId)
  const load = warmLoad(a, step, settings)
  const label = formatLoad(ex.load, settings, load)
  const work = a.loads[ex.id] ?? ex.startLoad
  const share = effectiveLoad(ex.load, settings, load) / (effectiveLoad(ex.load, settings, work) || 1)
  useEffect(() => {
    say(`Warm up. ${numberWord(step.reps)} easy reps at ${spokenLoad(label)}.`)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <>
      <div className="demo">
        <Demo demo={ex.demo} ex={ex} detail label={`Animated demo: ${ex.name}`} />
        <div className="small" style={{ position: 'absolute', left: 10, top: 10, background: 'var(--bg)', color: 'var(--info)', borderRadius: 6, padding: '3px 8px' }}>Warm-up {step.index + 1} of {step.of}</div>
      </div>
      <div>
        <h1 style={{ fontSize: 24 }}>{ex.name}</h1>
        <div className="small muted" style={{ marginTop: 2 }}>Easy, crisp reps to groove the movement. Not logged.</div>
      </div>
      <div className="card between">
        <div>
          <div className="small muted">Warm-up · about {shareWords(share)} of today's {formatLoad(ex.load, settings, work)}</div>
          <div className="big-num" style={{ fontSize: 30, marginTop: 4 }}>{label} × {step.reps}</div>
        </div>
      </div>
      <div className="card small muted">{setupHint(ex.load, settings, load, ex)}</div>
      <ActionBar label="Warm-up done" icon={<IconCheck />} onClick={onDone} />
    </>
  )
}

function Rest({ a, step, settings, setActive, onDone }: { a: ActiveSession; step: Extract<Step, { kind: 'rest' }>; settings: Settings; setActive: (a: ActiveSession) => void; onDone: () => void }) {
  const now = useNow(200)
  const endsAt = a.restEndsAt ?? now + step.sec * 1000
  const left = Math.max(0, (endsAt - now) / 1000)
  const total = Math.max(step.sec, left)
  const nw = nextWork(a, a.idx)
  const last = a.logs[a.logs.length - 1]
  const beeped = useRef<number>(-1)
  const finished = useRef(false)
  const spoke10 = useRef(false)
  const nexName = nw ? exercise(nw.slot.exerciseId).name.split(' (')[0] : ''
  useEffect(() => {
    if (a.notice) say(a.notice.replace(/ — /, '. ').replace(/:/, '.'))
    else if (step.reason === 'switch') say(`Switch. ${nexName}.`)
    else if (step.reason === 'walk') say(`Warm up with a brisk walk on the treadmill. Then ${nexName}.`)
    else say(`Rest. Next, ${nexName || 'finish'}.`)
    return () => stopSpeaking()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const s = Math.ceil(left)
    if (!spoke10.current && left <= 10.5 && left > 9 && step.sec > 20) { spoke10.current = true; say('Ten seconds') }
    if (left > 0 && s <= 3 && s !== beeped.current) {
      beeped.current = s
      if (settings.sound) beep(740, 120)
    }
    if (left <= 0 && !finished.current) {
      finished.current = true
      if (settings.sound) beep(1046, 380, 0.3)
      buzz([200, 80, 200])
      say('Go')
      onDone()
    }
  }, [left, settings.sound, onDone])

  const nex = nw ? exercise(nw.slot.exerciseId) : null
  const shortName = nexName.replace(/^(Flat |Seated |One-arm |Chest-supported |Standing |Single-leg )/, '')
  const label = step.reason === 'switch' ? `Go to ${shortName}` : step.reason === 'transition' ? 'Next exercise' : step.reason === 'warmup' ? 'Warm-up rest' : step.reason === 'walk' ? 'Treadmill walk' : 'Rest'
  const pairRest = nw ? a.plan.blocks[nw.block]?.restSec : undefined
  const nextLoad = nw && nex ? (nw.kind === 'warmup' ? warmLoad(a, nw, settings) : a.loads[nex.id]) : 0
  const nextReps = nw && nex ? (nw.kind === 'warmup' ? nw.reps : a.goals[nex.id]?.[nw.round] ?? nw.slot.repMin) : 0
  return (
    <>
      {a.notice && <div className="card small" role="status" style={{ borderColor: 'rgba(255,159,69,0.5)', color: 'var(--rest)' }}>{a.notice}</div>}
      {last && <LoggedSet a={a} setActive={setActive} settings={settings} />}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '14px 0 4px' }}>
        <div className="ring" style={{ width: 224, height: 224, background: `conic-gradient(var(--rest) 0 ${(left / total) * 100}%, var(--line) 0 100%)` }}>
          <div style={{ width: 200, height: 200, background: 'var(--bg)' }}>
            <div className="muted" style={{ fontSize: 13, textAlign: 'center', padding: '0 16px' }}>{label}</div>
            <div className="big-num" style={{ fontSize: 60, letterSpacing: -1 }}>{fmtClock(left)}</div>
            <div className="muted" style={{ fontSize: 13, textAlign: 'center', padding: '0 18px' }}>{step.reason === 'switch' ? `Superset: full ${fmtClock(pairRest ?? 120)} rest after both` : step.reason === 'walk' ? 'Brisk pace, slight incline' : `of ${fmtClock(step.sec)} · beeps at 0:03`}</div>
          </div>
        </div>
      </div>
      {nw && nex && (
        <>
          <div className="section-label">Up next</div>
          <div className="card ex-row">
            <div className="thumb"><Demo demo={nex.demo} ex={nex} still={0.35} label="" crop /></div>
            <div style={{ flex: 1 }}>
              <div className="name">{nw.kind === 'warmup' ? `Warm-up ${nw.index + 1}` : `Set ${nw.round + 1}`} · {nex.name}</div>
              <div className="sub">{formatLoad(nex.load, settings, nextLoad)} × {nextReps} · {setupHint(nex.load, settings, nextLoad, nex)}</div>
              <div className="small muted" style={{ marginTop: 2 }}>Tip: {nex.cues[2] ?? nex.cues[0] ?? 'Breathe and get ready.'}</div>
            </div>
          </div>
        </>
      )}
      <ActionBar label={step.reason === 'switch' ? `Start ${shortName} now` : step.reason === 'walk' ? 'Done walking' : 'Skip rest'} onClick={() => { finished.current = true; onDone() }}
        secondary={step.reason === 'switch' ? undefined : <>
          <button className="btn" style={{ flex: 1 }} onClick={() => setActive({ ...a, restEndsAt: Math.max(Date.now(), endsAt - 15000) })} aria-label="15 seconds less rest">−15 s</button>
          <button className="btn" style={{ flex: 1 }} onClick={() => setActive({ ...a, restEndsAt: endsAt + 30000 })} aria-label="30 seconds more rest">+30 s</button>
        </>} />
    </>
  )
}

function Summary({ a, settings, onDone }: { a: ActiveSession; settings: Settings; onDone: () => void }) {
  const care = isCareDay(a.plan.dayId)
  const [pain, setPain] = useState<number | null>(null)
  const [saving, setSaving] = useState(!care)
  const [savedOk, setSavedOk] = useState(false)
  const save = (p?: number) => {
    if (saved.has(a.sessionId)) { setSaving(false); setSavedOk(true); return }
    saved.add(a.sessionId)
    setSaving(true)
    finishSession(a, settings, p).finally(() => { setSaving(false); setSavedOk(true) })
  }
  useEffect(() => {
    if (!care) save()
    // save once on arrival for regular sessions; care sessions wait for the pain check
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const [endedAt] = useState(() => Date.now())
  const mins = Math.round((endedAt - a.startedAt) / 60000)
  const byEx = [...new Set(a.logs.map((l) => l.exerciseId))]
  const painNote = pain == null ? '' : pain <= 3 ? 'Good — weights progress as normal.' : pain <= 5 ? 'Sore — weights stay the same next time.' : 'Painful — next time is one step lighter. If pain stays at 6 or more, get the elbow checked by a physio.'
  return (
    <main className="screen">
      <div className="eyebrow">{care ? `${day(a.plan.dayId).name} complete` : 'Workout complete'}</div>
      <h1>Nice work.</h1>
      <div className="row">
        <div className="card" style={{ flex: 1 }}><div className="big-num" style={{ fontSize: 28 }}>{a.logs.length}</div><div className="small muted">sets</div></div>
        <div className="card" style={{ flex: 1 }}><div className="big-num" style={{ fontSize: 28 }}>{mins}</div><div className="small muted">minutes</div></div>
        <div className="card" style={{ flex: 1 }}><div className="big-num" style={{ fontSize: 28 }}>{byEx.length}</div><div className="small muted">exercises</div></div>
      </div>
      {care && (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h2 id="pain-q">How did the triceps feel during this?</h2>
          <div className="small muted">0 = nothing, 10 = worst. Up to 3 is fine and expected.</div>
          <div role="group" aria-labelledby="pain-q" style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 4 }}>
            {Array.from({ length: 11 }, (_, v) => (
              <button key={v} aria-pressed={pain === v} disabled={savedOk} onClick={() => setPain(v)}
                style={{ minHeight: 44, borderRadius: 10, fontWeight: 700, border: pain === v ? '2px solid var(--accent)' : '1px solid var(--line)', background: pain === v ? 'rgba(200,242,90,0.12)' : v <= 3 ? 'var(--card)' : v <= 5 ? 'rgba(255,159,69,0.10)' : 'rgba(255,107,107,0.12)' }}>{v}</button>
            ))}
          </div>
          {painNote && <div className="small" style={{ color: pain! <= 3 ? 'var(--accent)' : 'var(--rest)' }}>{painNote}</div>}
          {a.plan.dayId === 'care-triceps' && <div className="small muted">Tomorrow morning, Today asks how the elbow feels. Soreness that shows up overnight counts too.</div>}
        </div>
      )}
      <div className="scroll">
        {byEx.map((id) => {
          const ex = exercise(id)
          const logs = a.logs.filter((l) => l.exerciseId === id)
          return (
            <div key={id} className="card tight">
              <div className="name" style={{ fontWeight: 600 }}>{ex.name}</div>
              <div className="small muted" style={{ marginTop: 2 }}>{logs.map((l) => ex.hold ? `${l.reps} s` : `${formatLoad(ex.load, settings, l.load)} × ${l.reps}`).join(' · ')}</div>
            </div>
          )
        })}
      </div>
      <div className="small muted">{saving ? 'Saving and working out next targets…' : savedOk ? 'Saved. Next targets are on the Today screen.' : 'Pick a number to save.'}</div>
      {care && !savedOk
        ? <button className="btn primary" disabled={pain == null || saving} onClick={() => save(pain!)}>Save</button>
        : <button className="btn primary" onClick={onDone} disabled={saving}>Done</button>}
    </main>
  )
}
