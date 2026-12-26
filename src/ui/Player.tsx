import React, { useEffect, useMemo, useRef, useState } from 'react'
import { calibrate } from '../domain/calibrate'
import { effectiveLoad, formatLoad, powerblockSteps, setupHint, snapLoad, stepDown, stepUp, swapFits } from '../domain/equipment'
import { setupChange, warmLoadOf, type SetupChange } from '../domain/setup'
import { exercise, hasExercise } from '../domain/exercises'
import { day, isCareDay, isLegsDay } from '../domain/program'
import type { Settings, Slot } from '../domain/types'
import { Demo } from '../demo/Demo'
import { tempoOf } from '../demo/anatomy'
import { cueKey, cueWord, INTRO_SEC, READY_SEC, setSecOf, spokenCue, tempoAt, tempoSegs, type TempoKind, type TempoOrder, type TempoSeg, type TempoState } from '../domain/tempo'
import { beep, buzz, fmtClock, useNow, useWakeLock } from '../lib/device'
import { numberWord, say, spokenLoad, stopSpeaking } from '../lib/voice'
import { abandonSession, allDone, canReorder, doNext, finishSession, setsLeft, skipExercise, type ActiveSession, type Step } from '../session'
import { IconCheck, IconClose, IconGrid, IconPlay, IconSwap } from './Icons'
import { goBack, goBackTo, navigate, withQuery } from '../lib/router'
import { MovesGrid, type MoveItem } from './MovesGrid'

const saved = new Set<number>()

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

const warmLoad = (a: ActiveSession, st: WarmStep, settings: Settings) => warmLoadOf(exercise(st.slot.exerciseId), st.pct, a.loads, settings)

/** How to get the equipment to the next weight: the PowerBlock pin and micro weights, or the plates. */
function changeSteps(c: SetupChange, ex: ReturnType<typeof exercise>, settings: Settings): string[] {
  if (c.key === 'powerblock' && !settings.dumbbells) return powerblockSteps(c.from, c.to)
  return [setupHint(ex.load, settings, c.to, ex)]
}
const keyName = (k: SetupChange['key'], s: Settings) => (k === 'powerblock' && s.dumbbells ? 'dumbbells' : KEY_NAME[k])
const KEY_NAME: Record<SetupChange['key'], string> = { powerblock: 'PowerBlocks', bar: 'barbell', ezbar: 'EZ bar', handle: 'dumbbell handles', leg: 'leg attachment' }

/** "Change the PowerBlocks" card: from and to, and what to move. */
function ChangeCard({ c, ex, settings }: { c: SetupChange; ex: ReturnType<typeof exercise>; settings: Settings }) {
  const fmt = (v: number) => formatLoad(ex.load, settings, v)
  return (
    <div className="card change-card">
      <div className="small" style={{ color: 'var(--rest)', fontWeight: 600 }}>{c.from == null ? `Set up the ${keyName(c.key, settings)}` : `Change the ${keyName(c.key, settings)}`}</div>
      <div className="big-num" style={{ fontSize: '1.875rem', margin: '4px 0' }}>{c.from == null ? fmt(c.to) : <>{fmt(c.from)} <span className="muted">→</span> {fmt(c.to)}</>}</div>
      <ul>{changeSteps(c, ex, settings).map((t) => <li key={t}>{t}</li>)}</ul>
      {c.key === 'powerblock' && changeSteps(c, ex, settings).some((t) => /micro/i.test(t)) && <div className="small muted" style={{ marginTop: 4 }}>Both dumbbells. Micro weights are the 2.5 lb pieces inside the handle.</div>}
    </div>
  )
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
    setActive({ ...next, idx: i, restEndsAt: s.kind === 'rest' ? Date.now() + s.sec * 1000 : null, restPausedMs: null })
  }
  /** Drop the rest of an exercise today; when nothing is left, the workout is done. */
  const skip = (id: string) => {
    const next = skipExercise(a, id)
    if (allDone(next)) finish({ ...next, idx: Math.max(0, next.steps.length - 1) }, true)
    else setActive(next)
  }
  /** Leave the workout and land on the screen it was started from, without workout screens left in "back". */
  const exit = () => {
    const to = a.startIdx ?? 0
    setActive(null)
    goBackTo(to)
  }

  if (view === 'done') return <Summary a={a} settings={settings} onDone={exit} />
  if (view === 'moves') return <SessionMoves a={a} settings={settings} setActive={setActive} focus={focus} onSkip={skip} />

  const confirmEnd = sheet === 'end'
  // a skip can put another exercise at the same position, so the screen starts fresh
  const key = `${a.idx}-${a.skipped?.length ?? 0}`
  return (
    <main className="screen player" style={{ gap: 8 }}>
      <Header a={a} onClose={() => navigate(withQuery('sheet', 'end'))} onMoves={() => navigate('/workout/moves')} />
      <div className="wk">
      {step.kind === 'work'
        ? <Work key={key} a={a} step={step} settings={settings} setActive={setActive} onDone={advance} onSkip={() => skip(step.slot.exerciseId)} />
        : step.kind === 'warmup'
          ? <Warmup key={key} a={a} step={step} settings={settings} onDone={() => advance(a)} onSkip={() => skip(step.slot.exerciseId)} />
          : <Rest key={key} a={a} step={step} settings={settings} setActive={setActive} onDone={() => advance(a)} onSkip={skip} />}
      </div>
      {confirmEnd && (
        <>
          <div className="sheet-backdrop" onClick={() => goBack('/workout')} />
          <div role="dialog" aria-modal="true" aria-label="End workout" className="card sheet" style={{ position: 'fixed', left: 16, right: 16, bottom: 24, zIndex: 30, maxWidth: 448, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <h2>End workout?</h2>
            <div className="small muted">{a.logs.length} sets logged so far. Tip: the back button keeps the workout running in the background.</div>
            <button className="btn primary" onClick={() => finish(a, true)} disabled={a.logs.length === 0}>Finish and save</button>
            <button className="btn danger" onClick={() => { void abandonSession(a); exit() }}>Discard workout</button>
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
      {secondary}
      <button className="btn primary" style={{ opacity: armed ? 1 : 0.6, transition: 'opacity .2s' }} onClick={() => armed && onClick()} aria-disabled={!armed}>{icon}{label}</button>
    </div>
  )
}

/** Asks before dropping the rest of an exercise today. */
function SkipCard({ a, id, onSkip, onKeep }: { a: ActiveSession; id: string; onSkip: () => void; onKeep: () => void }) {
  const ex = exercise(id)
  const n = setsLeft(a, id)
  const partner = a.plan.blocks.find((b) => b.items.some((s) => s.exerciseId === id))?.items
    .find((s) => s.exerciseId !== id && !(a.skipped ?? []).includes(s.exerciseId))
  return (
    <div className="card" role="group" aria-label={`Skip ${ex.name}`} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <h2 style={{ fontSize: '1.125rem' }}>Skip {ex.name} today?</h2>
      <div className="small muted">
        {n > 0 ? `The ${n} ${n === 1 ? 'set' : 'sets'} left get dropped. ` : ''}It shows as skipped in your history, and its weight stays the same for next time.
        {partner ? ` ${exercise(partner.exerciseId).name} carries on by itself.` : ''}
      </div>
      <div className="row" style={{ gap: 8 }}>
        <button className="btn accent-outline" style={{ flex: 1 }} onClick={onSkip}>Skip it</button>
        <button className="btn" style={{ flex: 1 }} onClick={onKeep}>Keep it</button>
      </div>
    </div>
  )
}

function SessionMoves({ a, settings, setActive, focus, onSkip }: { a: ActiveSession; settings: Settings; setActive: (a: ActiveSession) => void; focus: string | null; onSkip: (id: string) => void }) {
  const onClose = () => goBack('/workout')
  const reorder = canReorder(a)
  const lastWorkIdx = (b: number) => a.steps.reduce((m, s, i) => (s.kind === 'work' && s.block === b ? i : m), -1)
  const cur = nextWork(a, a.idx)?.block
  const skipped = a.skipped ?? []
  const items: MoveItem[] = a.plan.blocks.flatMap((b, bi) => {
    const done = lastWorkIdx(bi) < a.idx
    const blockStatus: MoveItem['status'] = done ? 'done' : bi === cur ? 'now' : 'todo'
    return b.items.map((s) => {
      const status: MoveItem['status'] = skipped.includes(s.exerciseId) ? 'skipped' : blockStatus
      return {
        slot: { ...s, restSec: b.restSec }, load: a.loads[s.exerciseId], status, superset: b.items.length > 1,
        onDoNext: reorder && status === 'todo' ? () => { setActive(doNext(a, bi)); goBack('/workout', focus != null ? 2 : 1) } : undefined,
        onSkip: status === 'now' || status === 'todo' ? () => onSkip(s.exerciseId) : undefined,
      }
    })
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
        <div style={{ textAlign: 'center', flex: 1, minWidth: 0 }}>
          <div className="small muted" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{day(a.plan.dayId).name}</div>
          <div style={{ fontSize: '1rem', fontWeight: 600, marginTop: 2, whiteSpace: 'nowrap' }} aria-label={`Block ${cur + 1} of ${total}, ${fmtClock((now - a.startedAt) / 1000)} elapsed`}>Block {cur + 1} of {total} · {fmtClock((now - a.startedAt) / 1000)}</div>
        </div>
        <button className="btn icon" onClick={onMoves} aria-label="All moves and order"><IconGrid /></button>
      </div>
      <div className="row" style={{ gap: 4 }} aria-hidden="true">
        {a.plan.blocks.map((_, i) => <div key={i} style={{ flex: 1, height: 4, borderRadius: 2, background: i <= cur ? 'var(--accent)' : 'var(--line)' }} />)}
      </div>
    </>
  )
}

type TempoView = 'focus' | 'details'
const VIEW_KEY = 'tempoView'
const readView = (): TempoView => { try { return localStorage.getItem(VIEW_KEY) === 'details' ? 'details' : 'focus' } catch { return 'focus' } }
const saveView = (v: TempoView) => { try { localStorage.setItem(VIEW_KEY, v) } catch { /* ignore */ } }
/** Speech starts a little late on phones, so each word is started this much ahead of its beat. */
const VOICE_LEAD = 0.15
const KIND_COLOR: Record<TempoKind, string> = { lower: 'var(--info)', hold: 'var(--rest)', lift: 'var(--accent)' }
const KIND_LABEL: Record<TempoKind, string> = { lower: 'Lower', hold: 'Hold', lift: 'Lift' }

/** Milliseconds from the page clock, refreshed with the screen (about 30 times a second) while `on`. */
function useFrameClock(on: boolean) {
  const [now, setNow] = useState(() => performance.now())
  useEffect(() => {
    if (!on) return
    let raf = 0
    let last = 0
    const tick = (t: number) => {
      if (t - last >= 33) { last = t; setNow(t) }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [on])
  return now
}

/** Lower / hold / lift in the order this move does them, with a marker for where the rep is. */
function PhaseBar({ segs, kind, frac }: { segs: TempoSeg[]; kind: TempoKind | null; frac: number }) {
  const at = kind ? segs.findIndex((s) => s.kind === kind) : -1
  return (
    <div style={{ width: '100%' }} aria-hidden="true">
      <div className="phase-bar">
        {segs.map((s, i) => <i key={s.kind} style={{ flex: s.sec, background: i <= at ? KIND_COLOR[s.kind] : 'var(--line)', opacity: i < at ? 0.45 : 1 }} />)}
        {kind && <b style={{ left: `calc(${Math.min(1, frac) * 100}% - 2px)` }} />}
      </div>
      <div className="phase-labels">
        {segs.map((s) => <span key={s.kind} style={{ flex: s.sec }}>{KIND_LABEL[s.kind]}{s.sec > 1 ? ` ${s.sec} s` : ''}</span>)}
      </div>
    </div>
  )
}

const isLegMove = (ex: ReturnType<typeof exercise>) => ex.primary.some((m) => m === 'quads' || m === 'glutes' || m === 'hamstrings' || m === 'calves')
/** Which side is working: the weaker leg first when it's known. */
function sideName(side: number, ex: ReturnType<typeof exercise>, settings: Settings): string {
  if (!settings.weakLeg || !isLegMove(ex)) return `side ${side}`
  const first = settings.weakLeg, second = first === 'left' ? 'right' : 'left'
  return `${side === 1 ? first : second} leg`
}

function Work({ a, step, settings, setActive, onDone, onSkip }: { a: ActiveSession; step: WorkStep; settings: Settings; setActive: (a: ActiveSession) => void; onDone: (a: ActiveSession) => void; onSkip: () => void }) {
  const ex = exercise(step.slot.exerciseId)
  const goal = a.goals[ex.id]?.[step.round] ?? step.slot.repMin
  const deload = !!a.plan.cycle?.deload
  const hold = !!ex.hold
  const fast = !!ex.fast
  // an isometric press is held; a timed move like wrist circles just keeps going
  const press = hold && ex.primary.includes('triceps')
  const careSession = isCareDay(a.plan.dayId)
  const gentle = settings.care && !careSession && ex.primary.includes('triceps')
  const calibrating = !deload && (a.calibrating ?? []).includes(ex.id)
  const [reps, setReps] = useState(goal)
  const [rir, setRir] = useState(deload || hold ? 3 : gentle || a.plan.level === 'easy' ? 2 : 1)
  const [swapOpen, setSwapOpen] = useState(false)
  const [skipOpen, setSkipOpen] = useState(false)
  const pausedForSkip = useRef(false)
  const [view, setViewState] = useState(readView)
  const setView = (v: TempoView) => { setViewState(v); saveView(v) }
  // once the reps are done (or they stop early) the screen is for logging the set
  const [logging, setLogging] = useState(false)
  const [t0, setT0] = useState(() => performance.now())
  // while paused the clock stands still; resuming shifts the start so the set carries on from there
  const [pausedAt, setPausedAt] = useState<number | null>(null)
  const paused = pausedAt != null
  const load = a.loads[ex.id]
  // when the weights must be changed first, the set waits until they say it's done
  const [change] = useState(() => setupChange(a.steps, a.idx, a.loads, a.logs, settings))
  const [waiting, setWaiting] = useState(change != null)
  const gate = waiting && change ? { ...change, to: load ?? change.to } : null

  // one clock drives the figure, the big word, the phase bar, the beeps and the voice
  const sides = ex.perSide ? 2 : 1
  const order: TempoOrder = tempoOf(ex.demo) === 'lift' ? 'lift' : 'lower'
  const segs = useMemo(() => tempoSegs(order, fast), [order, fast])
  const workSec = hold ? goal : setSecOf(segs, goal, sides)
  const now = useFrameClock(!logging && !waiting && !paused)
  const t = ((pausedAt ?? now) - t0) / 1000
  const st = tempoAt(t, segs, order, goal, sides)
  const setSec = Math.min(workSec, Math.max(0, t - READY_SEC))
  const stage: TempoState['stage'] = hold ? (t < INTRO_SEC ? 'intro' : t < READY_SEC ? 'count' : setSec < goal ? 'rep' : 'done') : st.stage
  const count = Math.ceil(READY_SEC - t)
  const holdLeft = Math.ceil(goal - setSec)
  const ready = stage === 'intro' || stage === 'count'

  const announce = () => {
    if (press) say(`Hold. Set ${numberWord(step.round + 1)} of ${numberWord(step.rounds)}. Press at about seventy percent for ${numberWord(goal)} seconds.`)
    else if (hold) say(`${ex.name}. ${numberWord(goal)} seconds.`)
    else say(`${ex.name.split(' (')[0]}. Set ${numberWord(step.round + 1)} of ${numberWord(step.rounds)}. ${spokenLoad(formatLoad(ex.load, settings, a.loads[ex.id]))}, ${numberWord(goal)} reps${sides > 1 ? ' each side' : ''}.${sides > 1 && settings.weakLeg && isLegMove(ex) ? ` ${settings.weakLeg} leg first.` : ''}`)
  }
  useEffect(() => {
    if (gate) say(`Change weights. ${spokenLoad(formatLoad(ex.load, settings, gate.to))}. Tap when they're set.`)
    else announce()
    // announce once per set
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const spoken = useRef('')
  const beeped = useRef('')
  useEffect(() => {
    if (logging || waiting || paused) return
    // words lead their beat slightly; beeps land on it
    const tv = t + VOICE_LEAD
    let vKey: string
    let words: string
    let bKey: string
    if (hold) {
      const left = Math.ceil(goal - (tv - READY_SEC))
      vKey = tv < INTRO_SEC ? 'intro' : tv < READY_SEC ? `count:${Math.ceil(READY_SEC - tv)}` : left <= 0 ? 'done' : left === 10 && goal >= 20 ? 'ten' : 'go'
      words = vKey.startsWith('count') ? numberWord(Math.ceil(READY_SEC - tv)) : vKey === 'go' ? (press ? 'Press' : 'Go') : vKey === 'ten' ? 'Ten seconds' : vKey === 'done' ? (press ? 'Release' : 'Stop') : ''
      bKey = ready ? `count:${count}` : stage
    } else {
      const early = tempoAt(tv, segs, order, goal, sides)
      vKey = cueKey(early)
      words = spokenCue(early, goal, fast)
      bKey = cueKey(st)
    }
    if (vKey !== spoken.current && vKey !== 'intro') {
      // 'ten' and 'go' alternate for a hold; only say each once
      if (!(hold && vKey === 'go' && spoken.current === 'ten')) say(words)
      spoken.current = vKey
    }
    if (bKey !== beeped.current && bKey !== 'intro') {
      beeped.current = bKey
      if (settings.sound) {
        if (bKey.startsWith('count')) beep(660, 90, 0.18)
        else if (stage === 'done') beep(1046, 300, 0.3)
        else if (stage === 'switch') beep(780, 160, 0.2)
        else if (hold) { if (stage === 'rep' && setSec < 0.5) beep(990, 120, 0.2) }
        else if (st.kind === 'lower') beep(st.beat === 1 ? 440 : 520, st.beat === 1 ? 110 : 40, st.beat === 1 ? 0.16 : 0.08)
        else if (st.kind === 'hold') beep(600, 60, 0.12)
        else beep(990, 90, 0.18)
      }
    }
  })
  useEffect(() => {
    if (stage !== 'done' || logging) return
    buzz(200)
    setLogging(true)
  }, [stage, logging])

  const startNow = () => { setPausedAt(null); setT0(performance.now() - READY_SEC * 1000) }
  const pause = () => {
    stopSpeaking()
    setPausedAt(performance.now())
    say('Paused')
  }
  const resume = () => {
    if (pausedAt == null) return
    setT0(t0 + performance.now() - pausedAt)
    setPausedAt(null)
  }
  const pauseBtn = (style?: React.CSSProperties) => paused
    ? <button className="btn" style={style} onClick={resume}>Resume</button>
    : <button className="btn" style={style} onClick={pause}>Pause</button>
  const weightsSet = () => {
    setWaiting(false)
    announce()
    setT0(performance.now())
  }
  /** Back to the 3-2-1 count, from any point in the set. */
  const restart = () => {
    stopSpeaking()
    spoken.current = ''
    beeped.current = ''
    setLogging(false)
    setPausedAt(null)
    setT0(performance.now() - INTRO_SEC * 1000)
  }
  const stopEarly = () => {
    stopSpeaking()
    if (hold && setSec > 0 && setSec < goal) setReps(Math.floor(setSec))
    setPausedAt(null)
    setLogging(true)
  }

  const logged = a.logs.filter((l) => l.exerciseId === ex.id)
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
  /** Asking about a skip pauses the set; keeping the exercise picks it up again. */
  const openSkip = () => {
    setSwapOpen(false)
    if (!paused && !logging && !waiting) { stopSpeaking(); setPausedAt(performance.now()); pausedForSkip.current = true }
    setSkipOpen(true)
  }
  const keep = () => {
    setSkipOpen(false)
    if (pausedForSkip.current) { pausedForSkip.current = false; resume() }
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

  // what the screen says right now
  const word = paused ? 'Paused' : stage === 'intro' ? 'Get ready' : stage === 'count' ? String(count) : stage === 'switch' ? 'Switch sides' : stage === 'done' ? 'Done'
    : hold ? (press ? 'Hold' : 'Keep going') : cueWord(st, fast)
  const color = paused ? 'var(--muted)' : stage === 'rep' ? (hold ? 'var(--rest)' : st.kind ? KIND_COLOR[st.kind] : 'var(--text)') : stage === 'count' || stage === 'done' ? 'var(--accent)' : 'var(--text)'
  const seg = st.kind ? segs.find((s) => s.kind === st.kind) : undefined
  const beatLine = stage === 'intro' ? `${hold ? `${goal} s` : `${goal} reps${sides > 1 ? ' each side' : ''}`} · starting in ${count}`
    : stage === 'count' ? 'Get in position'
      : stage === 'switch' ? 'Other side next'
        : stage === 'rep' && !hold && seg && seg.sec > 1 ? `${st.beat} of ${seg.sec}` : ''
  const repLabel = hold ? (press ? `${goal} s hold` : `${goal} s`) : `${step.slot.repMin === step.slot.repMax ? step.slot.repMin : `${step.slot.repMin}–${step.slot.repMax}`} reps${ex.perSide ? ' each side' : ''}`
  const planLeft = a.plan.estimatedSec - (Date.now() - a.startedAt) / 1000
  const workoutLeft = planLeft > 0 ? `about ${Math.max(1, Math.round(planLeft / 60))} min to go` : `${Math.max(1, Math.round(-planLeft / 60))} min past the plan`
  const repNow = stage === 'rep' || stage === 'switch' ? st.rep : stage === 'done' ? goal : 0
  const caution = deload ? 'Deload · stop with 3–4 left' : gentle ? 'Triceps care · stop with 2+ left' : null
  const title = (toggle: TempoView | null) => (
    <div className="title-row">
      <div style={{ minWidth: 0, flex: '1 1 10rem' }}>
        <h1 style={{ fontSize: '1.375rem' }}>{ex.name.split(' (')[0]}</h1>
        <div className="small muted" style={{ marginTop: 2 }}>Set {step.round + 1} of {step.rounds} · {hold ? repLabel : `${formatLoad(ex.load, settings, load)} · ${repLabel}`}</div>
      </div>
      <div className="row" style={{ gap: 6, flexShrink: 0, marginLeft: 'auto' }}>
        <button className="chip" onClick={() => (skipOpen ? keep() : openSkip())} aria-expanded={skipOpen} aria-label={`Skip ${ex.name}`}>Skip</button>
        {swaps.length > 0 && <button className="btn icon" onClick={() => { setSkipOpen(false); setSwapOpen((x) => !x) }} aria-label="Swap exercise" aria-expanded={swapOpen}><IconSwap /></button>}
        {toggle && <button className="chip" onClick={() => setView(toggle)} style={{ fontWeight: 600 }}>{toggle === 'details' ? 'Details' : 'Focus'}</button>}
      </div>
    </div>
  )
  const skipCard = skipOpen && <SkipCard a={a} id={ex.id} onSkip={onSkip} onKeep={keep} />
  const swapCard = swapOpen && (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div className="small muted">Swap for the rest of today (same muscles):</div>
      {swaps.map((id) => <button key={id} className="btn" onClick={() => swap(id)}>{exercise(id).name}</button>)}
    </div>
  )
  const demo = <Demo demo={ex.demo} ex={ex} at={hold ? undefined : st.u} detail={view === 'details' && !logging} crop={view === 'focus' || logging} label={`Animated demo: ${ex.name}`} />

  if (gate) {
    return (
      <>
        <div className="wk-media">{demo}</div>
        <div className="wk-side">
        {title(null)}
        {swapCard}
        {skipCard}
        <ChangeCard c={gate} ex={ex} settings={settings} />
        {!hold && <div className="stepper">
          <button onClick={() => setLoad(stepDown(ex.load, settings, load))} aria-label="Lighter" disabled={ex.load === 'bodyweight' || stepDown(ex.load, settings, load) >= load}>−</button>
          <div className="val" style={{ fontSize: '1.0625rem' }}>{formatLoad(ex.load, settings, load)}</div>
          <button onClick={() => setLoad(stepUp(ex.load, settings, load))} aria-label="Heavier" disabled={ex.load === 'bodyweight' || stepUp(ex.load, settings, load) <= load}>+</button>
        </div>}
        <ActionBar label="Weights set, start" icon={<IconCheck />} onClick={weightsSet} />
        </div>
      </>
    )
  }

  if (!logging && view === 'focus') {
    return (
      <>
        <div className="wk-media">{demo}{caution && <div className="wk-chip right">{caution}</div>}</div>
        <div className="wk-side" style={{ '--pc': color } as React.CSSProperties}>
          <div className="wk-now" aria-live="off">
            <div className="wk-word">
              <div className="tempo-word" style={{ '--len': Math.max(5, word.length) } as React.CSSProperties}>{word}</div>
              <div className="small muted" style={{ minHeight: '1.3em' }}>{beatLine}</div>
            </div>
            <div className="wk-count">
              {hold
                ? <><div className="big-num">{ready ? goal : Math.max(0, holdLeft)}</div><div className="small muted">seconds left</div></>
                : <><div className="big-num">{repNow || '–'}<small>/{goal}</small></div><div className="small muted">{sides > 1 ? sideName(st.side, ex, settings) : 'reps'}</div></>}
            </div>
          </div>
          {!hold && <PhaseBar segs={segs} kind={stage === 'rep' ? st.kind : null} frac={st.repFrac} />}
          {title('details')}
          {swapCard}
          {skipCard}
          <div className="small muted wk-time">{fmtClock(setSec)} of {fmtClock(workSec)} this set · {workoutLeft}</div>
          <ul className="wk-cues">{ex.cues.map((c) => <li key={c}>{c}</li>)}</ul>
          {paused
            ? <ActionBar label="Resume" icon={<IconPlay />} onClick={resume} secondary={<button className="btn" onClick={restart}>Restart</button>} />
            : ready
              ? <ActionBar label="Start now" onClick={startNow} secondary={pauseBtn()} />
              : <ActionBar label="Done early" icon={<IconCheck />} onClick={stopEarly} secondary={<>{pauseBtn()}<button className="btn" onClick={restart} aria-label="Restart this set">Restart</button></>} />}
        </div>
      </>
    )
  }

  const progress = Math.min(100, (setSec / workSec) * 100)
  return (
    <>
      <div className={`wk-media${logging ? ' short' : ''}`}>
        {demo}
        {caution && <div className="wk-chip right">{caution}</div>}
      </div>
      <div className="wk-side">
      {title(logging ? null : 'focus')}
      {calibrating && ex.load !== 'bodyweight' && <div className="small muted">First sessions: the weight adjusts between sets.</div>}
      {swapCard}
      {skipCard}

      <div className="row" style={{ gap: 6 }}>
        {Array.from({ length: step.rounds }, (_, i) => {
          const log = logged.find((l) => l.setIndex === i)
          const cur = i === step.round
          return (
            <div key={i} className="card tight" style={{ flex: 1, textAlign: 'center', padding: '6px 4px', ...(cur ? { border: '2px solid var(--accent)', background: 'color-mix(in srgb, var(--accent) 12%, transparent)' } : log ? {} : { background: 'transparent', borderStyle: 'dashed' }) }}>
              <div className="small" style={{ color: cur ? 'var(--accent)' : 'var(--muted)' }}>Set {i + 1}{cur ? ' · now' : ''}</div>
              <div style={{ fontSize: '0.9375rem', fontWeight: 600, marginTop: 2 }}>{log ? `${log.reps} ✓` : cur ? `${goal}` : '—'}</div>
            </div>
          )
        })}
      </div>

      {!logging && <div className="card between" style={{ gap: 12, '--pc': color } as React.CSSProperties}>
        <div className="ring" style={{ width: 'min(6.5rem, 25vw)', height: 'min(6.5rem, 25vw)', background: `conic-gradient(var(--accent) 0 ${progress}%, var(--line) 0 100%)` }}>
          <div style={{ width: 'calc(100% - 0.75rem)', height: 'calc(100% - 0.75rem)' }}>
            <div className="big-num clock" style={{ fontSize: hold && !ready && !logging ? 'min(2.25rem, 9vw)' : 'min(1.75rem, 7vw)' }}>{hold && !ready && !logging ? Math.max(0, holdLeft) : fmtClock(setSec)}</div>
            <div className="small muted" style={{ fontSize: '0.75rem' }}>{hold && !ready && !logging ? 'seconds left' : `of ${fmtClock(workSec)}`}</div>
          </div>
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="tempo-word small-word">{logging ? (stage === 'done' ? 'Done' : 'Stopped') : word}</div>
          <div style={{ fontFamily: 'var(--head)', fontSize: '1.125rem', fontWeight: 700, marginTop: 2 }}>
            {hold ? (press ? `Hold ${goal} s at about 70%` : `${goal} s at an easy pace`) : <>Rep {repNow || '–'} <span className="muted" style={{ fontSize: '0.9375rem' }}>of {goal}{sides > 1 ? ` · ${sideName(st.side, ex, settings)}` : ''}</span></>}
          </div>
          {!logging && <div className="small muted" style={{ marginTop: 2 }}>{beatLine || (fast ? 'Fast and light' : 'Tempo 3-1-1')}</div>}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flexShrink: 0 }}>
          {!logging && <button className="chip" onClick={paused ? resume : pause} style={{ fontWeight: 600 }} aria-label={paused ? 'Resume the set timer' : 'Pause the set timer'}>{paused ? 'Resume' : 'Pause'}</button>}
          {ready && !logging && !paused
            ? <button className="chip" onClick={startNow} style={{ fontWeight: 600 }}>Start now</button>
            : <button className="chip" onClick={restart} style={{ fontWeight: 600 }} aria-label="Restart the set timer">Restart</button>}
        </div>
      </div>}

      {!hold && ex.load !== 'bodyweight' && <div className="between">
        <div className="stepper" style={{ flex: 1 }}>
          <button onClick={() => setLoad(stepDown(ex.load, settings, load))} aria-label="Lighter" disabled={stepDown(ex.load, settings, load) >= load}>−</button>
          <div className="val" style={{ fontSize: '1.0625rem' }}>{formatLoad(ex.load, settings, load)}</div>
          <button onClick={() => setLoad(stepUp(ex.load, settings, load))} aria-label="Heavier" disabled={stepUp(ex.load, settings, load) <= load}>+</button>
        </div>
      </div>}
      {ex.load === 'bodyweight-plus' && load > 0 && <div className="card tight small" style={{ color: 'var(--info)' }}>{setupHint(ex.load, settings, load, ex)}.</div>}

      <div className="row" style={{ alignItems: 'flex-end' }}>
        <div style={{ flex: 1 }}>
          <div className="small muted" style={{ marginBottom: 6 }}>{hold ? (press ? 'Seconds held' : 'Seconds') : sides > 1 && isLegMove(ex) ? 'Reps, weaker leg' : 'Reps'}</div>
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

      <ActionBar label={logging ? 'Log set' : 'Set done'} icon={<IconCheck />} onClick={logSet} secondary={logging ? <button className="btn" onClick={restart} aria-label="Do this set again">Restart</button> : undefined} />
      </div>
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
          <span style={{ fontSize: '1rem', fontWeight: 600, whiteSpace: 'nowrap' }}>{formatLoad(ex.load, settings, last.load)} × {last.reps} · {last.rir === 3 ? '3+' : last.rir} left</span>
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

function Warmup({ a, step, settings, onDone, onSkip }: { a: ActiveSession; step: WarmStep; settings: Settings; onDone: () => void; onSkip: () => void }) {
  const [skipOpen, setSkipOpen] = useState(false)
  const ex = exercise(step.slot.exerciseId)
  const load = warmLoad(a, step, settings)
  const label = formatLoad(ex.load, settings, load)
  const work = a.loads[ex.id] ?? ex.startLoad
  const share = effectiveLoad(ex.load, settings, load) / (effectiveLoad(ex.load, settings, work) || 1)
  const [change] = useState(() => setupChange(a.steps, a.idx, a.loads, a.logs, settings))
  useEffect(() => {
    say(`Warm up. ${change ? 'Set the weights first. ' : ''}${numberWord(step.reps)} easy reps at ${spokenLoad(label)}.`)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <>
      <div className="wk-media">
        <Demo demo={ex.demo} ex={ex} detail label={`Animated demo: ${ex.name}`} />
        <div className="wk-chip">Warm-up {step.index + 1} of {step.of}</div>
      </div>
      <div className="wk-side">
      <div className="between">
        <div style={{ minWidth: 0 }}>
          <h1 style={{ fontSize: '1.375rem' }}>{ex.name.split(' (')[0]}</h1>
          <div className="small muted" style={{ marginTop: 2 }}>Easy, crisp reps to groove the movement. Not logged.</div>
        </div>
        <button className="chip" style={{ flexShrink: 0 }} onClick={() => setSkipOpen((x) => !x)} aria-expanded={skipOpen} aria-label={`Skip ${ex.name}`}>Skip</button>
      </div>
      {skipOpen && <SkipCard a={a} id={ex.id} onSkip={onSkip} onKeep={() => setSkipOpen(false)} />}
      <div className="card between">
        <div>
          <div className="small muted">Warm-up · about {shareWords(share)} of today's {formatLoad(ex.load, settings, work)}</div>
          <div className="big-num" style={{ fontSize: '2rem', marginTop: 4 }}>{label} × {step.reps}</div>
        </div>
      </div>
      {change ? <ChangeCard c={change} ex={ex} settings={settings} /> : <div className="card small muted">{setupHint(ex.load, settings, load, ex)}</div>}
      <ActionBar label="Warm-up done" icon={<IconCheck />} onClick={onDone} />
      </div>
    </>
  )
}

function Rest({ a, step, settings, setActive, onDone, onSkip }: { a: ActiveSession; step: Extract<Step, { kind: 'rest' }>; settings: Settings; setActive: (a: ActiveSession) => void; onDone: () => void; onSkip: (id: string) => void }) {
  const [skipOpen, setSkipOpen] = useState(false)
  const now = useNow(200)
  const endsAt = a.restEndsAt ?? now + step.sec * 1000
  const paused = a.restPausedMs != null
  const left = paused ? (a.restPausedMs ?? 0) / 1000 : Math.max(0, (endsAt - now) / 1000)
  const total = Math.max(step.sec, left)
  const nw = nextWork(a, a.idx)
  const last = a.logs[a.logs.length - 1]
  const beeped = useRef<number>(-1)
  const finished = useRef(false)
  const spoke10 = useRef(false)
  const nexName = nw ? exercise(nw.slot.exerciseId).name.split(' (')[0] : ''
  const nextChange = nw ? setupChange(a.steps, a.steps.indexOf(nw), a.loads, a.logs, settings) : null
  useEffect(() => {
    const swap = nextChange && nw ? ` Change weights to ${spokenLoad(formatLoad(exercise(nw.slot.exerciseId).load, settings, nextChange.to))}.` : ''
    if (a.notice) say(a.notice.replace(/ — /, '. ').replace(/:/, '.') + swap)
    else if (step.reason === 'switch') say(`Switch. ${nexName}.${swap}`)
    else if (step.reason === 'walk') say(`Warm up with a brisk walk on the treadmill. Then ${nexName}.`)
    else say(`Rest. Next, ${nexName || 'finish'}.${swap}`)
    return () => stopSpeaking()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (paused) return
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
  }, [left, paused, settings.sound, onDone])
  const pauseRest = () => { stopSpeaking(); setActive({ ...a, restPausedMs: Math.max(0, endsAt - Date.now()) }) }
  const resumeRest = () => setActive({ ...a, restEndsAt: Date.now() + (a.restPausedMs ?? 0), restPausedMs: null })
  /** Shorter or longer rest, paused or not. */
  const shift = (ms: number) => paused
    ? setActive({ ...a, restPausedMs: Math.max(1000, (a.restPausedMs ?? 0) + ms) })
    : setActive({ ...a, restEndsAt: ms < 0 ? Math.max(Date.now(), endsAt + ms) : endsAt + ms })

  const nex = nw ? exercise(nw.slot.exerciseId) : null
  const label = step.reason === 'switch' ? 'Switch exercise' : step.reason === 'transition' ? 'Next exercise' : step.reason === 'warmup' ? 'Warm-up rest' : step.reason === 'walk' ? 'Treadmill walk' : 'Rest'
  const pairRest = nw ? a.plan.blocks[nw.block]?.restSec : undefined
  const nextLoad = nw && nex ? (nw.kind === 'warmup' ? warmLoad(a, nw, settings) : a.loads[nex.id]) : 0
  const nextReps = nw && nex ? (nw.kind === 'warmup' ? nw.reps : a.goals[nex.id]?.[nw.round] ?? nw.slot.repMin) : 0
  return (
    <>
      <div className="wk-top">
        <div className="wk-rest">
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 600 }}>{paused ? `${label} · paused` : label}</div>
            <div className="small muted">{step.reason === 'switch' ? `Superset: full ${fmtClock(pairRest ?? 120)} rest after both` : step.reason === 'walk' ? 'Brisk pace, slight incline' : `of ${fmtClock(step.sec)} · beeps at 0:03`}</div>
          </div>
          <div className="big-num clock wk-clock">{fmtClock(left)}</div>
        </div>
        <div className="bar-track" aria-hidden="true"><div className="bar-fill" style={{ width: `${(left / total) * 100}%`, background: 'var(--rest)' }} /></div>
        {a.notice && <div className="card tight small" role="status" style={{ borderColor: 'color-mix(in srgb, var(--rest) 50%, transparent)', color: 'var(--rest)' }}>{a.notice}</div>}
      </div>
      {nw && nex && <div className="wk-media"><Demo demo={nex.demo} ex={nex} crop label={`Next: ${nex.name}`} /><div className="wk-chip">Up next</div></div>}
      <div className="wk-side">
        {nw && nex && (
          <>
            <div className="title-row">
              <div style={{ minWidth: 0, flex: '1 1 10rem' }}>
                <h1 style={{ fontSize: '1.375rem' }}>{nex.name.split(' (')[0]}</h1>
                <div className="small muted" style={{ marginTop: 2 }}>{nw.kind === 'warmup' ? `Warm-up ${nw.index + 1}` : `Set ${nw.round + 1} of ${nw.rounds}`} · {nex.load === 'bodyweight' ? `${nextReps}${nex.hold ? ' s' : ' reps'}` : `${formatLoad(nex.load, settings, nextLoad)} × ${nextReps}`}{nex.perSide ? ' each side' : ''}</div>
              </div>
              <button className="chip" style={{ flexShrink: 0 }} onClick={() => setSkipOpen((x) => !x)} aria-expanded={skipOpen} aria-label={`Skip ${nex.name}`}>Skip</button>
            </div>
            {skipOpen && <SkipCard a={a} id={nex.id} onSkip={() => onSkip(nex.id)} onKeep={() => setSkipOpen(false)} />}
            {nextChange ? <ChangeCard c={nextChange} ex={nex} settings={settings} /> : <div className="small muted">Tip: {nex.cues[2] ?? nex.cues[0] ?? 'Breathe and get ready.'}</div>}
          </>
        )}
        {nex && <ul className="wk-cues">{nex.cues.map((c) => <li key={c}>{c}</li>)}</ul>}
        {last && <LoggedSet a={a} setActive={setActive} settings={settings} />}
        <ActionBar label={step.reason === 'switch' ? 'Start now' : step.reason === 'walk' ? 'Done walking' : 'Skip rest'} onClick={() => { finished.current = true; onDone() }}
          secondary={<>
            {step.reason !== 'switch' && <button className="btn" onClick={() => shift(-15000)} aria-label="15 seconds less rest">−15 s</button>}
            <button className="btn" onClick={paused ? resumeRest : pauseRest} aria-label={paused ? 'Resume the rest timer' : 'Pause the rest timer'}>{paused ? 'Resume' : 'Pause'}</button>
            {step.reason !== 'switch' && <button className="btn" onClick={() => shift(30000)} aria-label="30 seconds more rest">+30 s</button>}
          </>} />
      </div>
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
        <div className="card" style={{ flex: 1 }}><div className="big-num" style={{ fontSize: '1.875rem' }}>{a.logs.length}</div><div className="small muted">sets</div></div>
        <div className="card" style={{ flex: 1 }}><div className="big-num" style={{ fontSize: '1.875rem' }}>{mins}</div><div className="small muted">minutes</div></div>
        <div className="card" style={{ flex: 1 }}><div className="big-num" style={{ fontSize: '1.875rem' }}>{byEx.length}</div><div className="small muted">exercises</div></div>
      </div>
      {care && (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h2 id="pain-q">How did the triceps feel during this?</h2>
          <div className="small muted">0 = nothing, 10 = worst. Up to 3 is fine and expected.</div>
          <div role="group" aria-labelledby="pain-q" style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 4 }}>
            {Array.from({ length: 11 }, (_, v) => (
              <button key={v} aria-pressed={pain === v} disabled={savedOk} onClick={() => setPain(v)}
                style={{ minHeight: 44, borderRadius: 10, fontWeight: 700, border: pain === v ? '2px solid var(--accent)' : '1px solid var(--line)', background: pain === v ? 'color-mix(in srgb, var(--accent) 12%, transparent)' : v <= 3 ? 'var(--card)' : v <= 5 ? 'color-mix(in srgb, var(--rest) 10%, transparent)' : 'color-mix(in srgb, var(--danger) 12%, transparent)' }}>{v}</button>
            ))}
          </div>
          {painNote && <div className="small" style={{ color: pain! <= 3 ? 'var(--accent)' : 'var(--rest)' }}>{painNote}</div>}
          {a.plan.dayId === 'care-triceps' && <div className="small muted">Tomorrow morning, Today asks how the elbow feels. Soreness that shows up overnight counts too.</div>}
        </div>
      )}
      {isLegsDay(a.plan.dayId) && (
        <div className="card good">
          <strong>Cool down first.</strong> Walk slowly for 3–5 minutes, then sit and drink some water. Stopping suddenly after legs can make you lightheaded.
        </div>
      )}
      {!!a.skipped?.length && (
        <div className="card tight small">
          <span className="muted">Skipped today: </span>{a.skipped.map((id) => exercise(id).name).join(', ')}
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
