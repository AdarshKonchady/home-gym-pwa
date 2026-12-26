import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { db, DEFAULT_SETTINGS, loadSettings, patchSettings, requestPersistence } from './db'
import { hasExercise, registerCustomExercises } from './domain/exercises'
import { day, setCarePhase, setLegLevel, setProgramOverrides, type ProgramOverrides } from './domain/program'
import { fitToHandles, microInHandles } from './domain/setup'
import { atPlace } from './domain/places'
import type { Exercise, Settings } from './domain/types'
import { fmtClock, useNow } from './lib/device'
import { historyIdx, match, navigate, useLocation } from './lib/router'
import { setVoiceEnabled } from './lib/voice'
import { loadActive, saveActive, type ActiveSession } from './session'
import { DayEditor, type EditorView } from './ui/DayEditor'
import { IconDumbbell, IconFood, IconGear, IconMedical, IconProgram, IconProgress, IconToday } from './ui/Icons'
import { Player } from './ui/Player'
import { Program } from './ui/Program'
import { SideNav } from './ui/SideNav'
import { Progress } from './ui/Progress'
import { AddGear, AddPlate, GearItem, SetupScreen } from './ui/Setup'
import { MoveDetail, MoveLibrary } from './ui/Learn'
import { PlaceEditor } from './ui/Places'
import { boot, startDemo, syncGym, useHealth } from './health/store'
import { Food } from './health/ui/Food'
import { Hub } from './health/ui/Hub'
import { Login } from './health/ui/Login'
import { Medical } from './health/ui/Medical'
import { Reports } from './health/ui/Reports'
import { Targets } from './health/ui/Targets'
import { CareScreen, TrainingDays } from './ui/Care'
import { TimePicker } from './ui/TimePicker'
import { Today } from './ui/Today'

const TABS = [
  { path: '/', label: 'Today', icon: <IconToday /> },
  { path: '/program', label: 'Program', icon: <IconProgram /> },
  { path: '/progress', label: 'Progress', icon: <IconProgress /> },
  { path: '/gear', label: 'Gear', icon: <IconGear /> },
] as const

/** Main sections once the health dashboard is on; the workout app is one of them. */
const SECTIONS = [
  { path: '/hub', label: 'Today', icon: <IconToday /> },
  { path: '/food', label: 'Food', icon: <IconFood /> },
  { path: '/', label: 'Workout', icon: <IconDumbbell /> },
  { path: '/medical', label: 'Medical', icon: <IconMedical /> },
  { path: '/reports', label: 'Reports', icon: <IconProgress /> },
] as const
const isHealthPath = (p: string) => ['/hub', '/food', '/medical', '/reports', '/targets'].includes(p)

function Redirect({ to }: { to: string }) {
  useEffect(() => { navigate(to, { replace: true }) }, [to])
  return null
}

function ResumeBar({ a }: { a: ActiveSession }) {
  const now = useNow(1000)
  return (
    <button className="resume-bar" onClick={() => navigate('/workout')}>
      <span className="dot" aria-hidden="true" />
      <span style={{ flex: 1, textAlign: 'left' }}>
        <span style={{ display: 'block', fontWeight: 700 }}>{a.finished ? 'Workout finished' : 'Workout in progress'}</span>
        <span className="small" style={{ opacity: 0.8 }}>{day(a.plan.dayId).name} · {fmtClock((now - a.startedAt) / 1000)}</span>
      </span>
      <span style={{ fontWeight: 700 }}>{a.finished ? 'View' : 'Resume'} ›</span>
    </button>
  )
}

/** Screen titles for the browser/tab switcher and screen readers. */
function titleFor(path: string): string {
  if (path === '/hub') return 'Today'
  if (path === '/food') return 'Food'
  if (path === '/medical') return 'Medical'
  if (path === '/reports') return 'Reports'
  if (path === '/targets') return 'Settings'
  if (path === '/') return 'Workout'
  if (path === '/today/time') return 'Session length'
  if (path === '/today/moves') return "Today's moves"
  if (path === '/program') return 'Program'
  if (path === '/program/days') return 'Training days'
  if (path.startsWith('/program/')) return 'Edit day'
  if (path === '/care') return 'Triceps care'
  if (path === '/gear/plates/new') return 'Add plates'
  if (path === '/gear/add') return 'Add equipment'
  if (path.startsWith('/gear/place/')) return 'Gym'
  if (path === '/moves') return 'Learn the moves'
  if (path.startsWith('/moves/')) return 'How to do it'
  if (path.startsWith('/gear/item/')) return 'Equipment'
  if (path === '/progress') return 'Progress'
  if (path === '/gear' || path === '/setup') return 'Gear'
  if (path === '/workout/moves') return 'Workout · moves'
  if (path === '/workout/done') return 'Workout complete'
  if (path.startsWith('/workout')) return 'Workout'
  return 'Home Gym'
}

export default function App() {
  return <><SideNav /><Screens /></>
}

function Screens() {
  const settings = useLiveQuery(loadSettings, [])
  const custom = useLiveQuery(async () => {
    const [ex, prog] = await db.kv.bulkGet(['customExercises', 'program'])
    return { exercises: (ex?.value as Exercise[]) ?? [], program: (prog?.value as ProgramOverrides) ?? {} }
  }, [])
  const [active, setActive] = useState<ActiveSession | null>(() => loadActive())
  const { path, query } = useLocation()
  const first = useRef(true)
  const health = useHealth()
  const dashboard = health.status === 'ready' || health.status === 'demo'
  const landed = useRef(false)

  useEffect(() => { void boot() }, [])
  // with no sign-in set up yet, the dashboard opens with sample data
  useEffect(() => { if (health.status === 'gym' && isHealthPath(path)) startDemo() }, [health.status, path])
  // the site opens on the dashboard; after that, "/" is the Workout section
  useEffect(() => {
    if (health.status === 'loading' || health.status === 'login') return
    if (!landed.current && health.status === 'ready' && location.pathname === '/' && !loadActive()) navigate('/hub', { replace: true })
    landed.current = true
  }, [health.status])
  // copy a finished workout to the server
  const wasActive = useRef(!!active)
  useEffect(() => { if (wasActive.current && !active) void syncGym(); wasActive.current = !!active }, [active])

  useEffect(() => { saveActive(active) }, [active])
  // A workout saved before the micro-weight setting: keep the micro weights that are in the handles now
  // (from its last PowerBlock set) and move its PowerBlock weights onto the settings that allows.
  const asked = useRef(false)
  useEffect(() => {
    if (!settings || !active || active.handles !== undefined) return
    const fit = (s: Settings) => setActive({ ...active, loads: fitToHandles(active.loads, s), handles: s.pbMicro ?? null })
    const seen = settings.pbMicroPicked ? null : microInHandles(active.logs)
    if (seen == null || seen === (settings.pbMicro ?? null)) { fit(settings); return }
    // save the setting first; this runs again once it's saved
    if (asked.current) return
    asked.current = true
    patchSettings({ pbMicro: seen }).catch(() => fit({ ...settings, pbMicro: seen }))
  }, [settings, active])
  useEffect(() => { void requestPersistence() }, [])
  useEffect(() => { setVoiceEnabled(!!settings?.voice) }, [settings?.voice])
  // reopening the app mid-workout drops you back into it (Today stays underneath for the back button)
  useEffect(() => {
    if (loadActive() && !loadActive()?.finished && location.pathname === '/') navigate('/workout')
  }, [])
  // titles + move focus to the new screen's heading so screen readers announce it
  useEffect(() => {
    document.title = `${titleFor(path)} · ${dashboard ? 'Health' : 'Home Gym'}`
    if (first.current) { first.current = false; return }
    requestAnimationFrame(() => {
      const h = document.querySelector<HTMLElement>('main h1')
      if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }) }
    })
  }, [path, dashboard])

  if (health.status === 'login') return <div className="app"><Login /></div>
  if (health.status === 'loading' || !settings || !custom) return <div className="app" aria-busy="true" />
  // user edits are module-level registries read by the domain layer; refresh them before rendering
  registerCustomExercises(custom.exercises)
  setProgramOverrides(custom.program, hasExercise)
  // `home` is what's saved and what the Gear screens edit; `s` is the gear where the user trains now
  const home: Settings = settings ?? DEFAULT_SETTINGS
  const s: Settings = atPlace(home)
  setCarePhase(s.carePhase)
  setLegLevel(s.legLevel)

  const startWorkout = (a: ActiveSession) => {
    setActive({ ...a, startIdx: historyIdx(), handles: s.pbMicro ?? null })
    navigate('/workout')
  }

  // gear sub-screens: reachable from first-run setup and from the Gear tab
  const gearItem = match('/gear/item/:id', path)
  if (path === '/gear/plates/new') return <div className="app"><AddPlate settings={home} /></div>
  if (path === '/gear/add') return <div className="app"><AddGear settings={home} /></div>
  if (gearItem) return <div className="app"><GearItem key={gearItem.id} settings={home} id={gearItem.id} /></div>
  const place = match('/gear/place/:id', path)
  if (place) return <div className="app"><PlaceEditor key={place.id} settings={home} id={place.id} /></div>

  if (path === '/targets') return dashboard ? <div className="app"><Targets key={String(health.loaded)} /></div> : <div className="app" aria-busy="true" />
  if (!s.setupDone && !isHealthPath(path)) return <div className="app"><SetupScreen settings={home} firstRun /></div>
  if (path === '/setup') return <Redirect to="/" />

  // ---- how to do each move (also opened from the middle of a workout)
  if (path === '/moves') return <div className="app"><MoveLibrary settings={s} /></div>
  const move = match('/moves/:id', path)
  if (move) return <div className="app"><MoveDetail key={move.id} settings={s} id={move.id} /></div>

  // ---- workout
  if (path.startsWith('/workout')) {
    if (!active) return <Redirect to="/" />
    // wait for the weights to be fitted to the handles (and the setting saved) before showing a set
    if (active.handles === undefined) return <div className="app" aria-busy="true" />
    const view = path === '/workout/moves' ? 'moves' : path === '/workout/done' || active.finished ? 'done' : 'run'
    return <div className="app"><Player active={active} setActive={setActive} settings={s} view={view} sheet={query.get('sheet')} focus={query.get('focus')} /></div>
  }

  // ---- full-screen sub-screens
  const edit = match('/program/:day/edit', path) ?? match('/program/:day/edit/:sub', path) ?? match('/program/:day/edit/pick/:i', path)
  if (edit) {
    let view: EditorView = { kind: 'list' }
    if (path.endsWith('/add')) view = { kind: 'add' }
    else if (path.endsWith('/new-exercise')) view = { kind: 'new', for: query.get('for') ?? 'add' }
    else if (edit.i != null) view = { kind: 'pick', index: Number(edit.i) }
    try { day(edit.day) } catch { return <Redirect to="/program" /> }
    return <div className="app"><DayEditor key={edit.day} dayId={edit.day} view={view} overrides={custom.program} customExercises={custom.exercises} settings={s} /></div>
  }
  if (path === '/program/days') return <div className="app"><TrainingDays settings={s} /></div>
  if (path === '/care') return <div className="app"><CareScreen settings={s} /></div>
  if (path === '/today/time') return <div className="app"><TimePicker settings={s} /></div>
  if (path === '/today/moves') return <div className="app"><Today settings={s} active={active} onStart={startWorkout} view="moves" focus={query.get('focus')} /></div>

  // ---- tabs
  const inHealth = isHealthPath(path)
  if (inHealth && !dashboard) return <div className="app" aria-busy="true" />
  const tab = TABS.find((t) => t.path === path)
  if (!tab && !inHealth) return <Redirect to="/" />
  let screen: ReactNode
  if (path === '/hub') screen = <Hub settings={s} />
  else if (path === '/food') screen = <Food />
  else if (path === '/medical') screen = <Medical />
  else if (path === '/reports') screen = <Reports />
  else if (path === '/') screen = <Today settings={s} active={active} onStart={startWorkout} view="list" sheet={query.get('sheet')} />
  else if (path === '/program') screen = <Program settings={s} />
  else if (path === '/progress') screen = <Progress settings={s} />
  else screen = <SetupScreen settings={home} />

  return (
    <div className="app">
      {dashboard && !inHealth && (
        <div className="sub-tabs"><div className="seg" role="group" aria-label="Workout pages">
          {TABS.map((t) => <button key={t.path} aria-pressed={path === t.path} onClick={() => path !== t.path && navigate(t.path, { replace: true })}>{t.path === '/' ? 'Workout' : t.label}</button>)}
        </div></div>
      )}
      {screen}
      <div className="bottom-chrome">
        {active && <ResumeBar a={active} />}
        <nav className="tabs" aria-label="Main">
          {(dashboard ? SECTIONS : TABS).map((t) => (
            <button key={t.path} aria-current={path === t.path || (dashboard && t.path === '/' && !inHealth) ? 'page' : undefined} onClick={() => path !== t.path && navigate(t.path, { replace: true })}>{t.icon}{t.label}</button>
          ))}
        </nav>
      </div>
    </div>
  )
}
