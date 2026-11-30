import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { db, DEFAULT_SETTINGS, loadSettings, requestPersistence } from './db'
import { hasExercise, registerCustomExercises } from './domain/exercises'
import { setProgramOverrides, type ProgramOverrides } from './domain/program'
import type { Exercise } from './domain/types'
import { setVoiceEnabled } from './lib/voice'
import type { Settings } from './domain/types'
import { loadActive, saveActive, type ActiveSession } from './session'
import { IconGear, IconProgram, IconProgress, IconToday } from './ui/Icons'
import { Player } from './ui/Player'
import { Program } from './ui/Program'
import { Progress } from './ui/Progress'
import { SetupScreen } from './ui/Setup'
import { TimePicker } from './ui/TimePicker'
import { Today } from './ui/Today'
import { DayEditor } from './ui/DayEditor'

type Tab = 'today' | 'program' | 'progress' | 'gear'

export default function App() {
  const settings = useLiveQuery(loadSettings, [])
  const custom = useLiveQuery(async () => {
    const [ex, prog] = await db.kv.bulkGet(['customExercises', 'program'])
    return { exercises: (ex?.value as Exercise[]) ?? [], program: (prog?.value as ProgramOverrides) ?? {} }
  }, [])
  const [tab, setTab] = useState<Tab>('today')
  const [picker, setPicker] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  const [active, setActive] = useState<ActiveSession | null>(() => loadActive())

  useEffect(() => { saveActive(active) }, [active])
  useEffect(() => { void requestPersistence() }, [])
  useEffect(() => { setVoiceEnabled(!!settings?.voice) }, [settings?.voice])

  if (!settings || !custom) return <div className="app" aria-busy="true" />
  // user edits are module-level registries read by the domain layer; refresh them before rendering
  registerCustomExercises(custom.exercises)
  setProgramOverrides(custom.program, hasExercise)
  const s: Settings = settings ?? DEFAULT_SETTINGS

  if (!s.setupDone) return <div className="app"><SetupScreen settings={s} firstRun /></div>
  if (active) return <div className="app"><Player active={active} setActive={setActive} settings={s} /></div>
  if (picker) return <div className="app"><TimePicker settings={s} onClose={() => setPicker(false)} /></div>
  if (editing) return <div className="app"><DayEditor dayId={editing} settings={s} overrides={custom.program} customExercises={custom.exercises} onClose={() => setEditing(null)} /></div>

  return (
    <div className="app">
      {tab === 'today' && <Today settings={s} onPickTime={() => setPicker(true)} onStart={setActive} />}
      {tab === 'program' && <Program onPick={() => setTab('today')} onEdit={setEditing} />}
      {tab === 'progress' && <Progress settings={s} />}
      {tab === 'gear' && <SetupScreen settings={s} />}
      <nav className="tabs" aria-label="Main">
        <button aria-current={tab === 'today' ? 'page' : undefined} onClick={() => setTab('today')}><IconToday />Today</button>
        <button aria-current={tab === 'program' ? 'page' : undefined} onClick={() => setTab('program')}><IconProgram />Program</button>
        <button aria-current={tab === 'progress' ? 'page' : undefined} onClick={() => setTab('progress')}><IconProgress />Progress</button>
        <button aria-current={tab === 'gear' ? 'page' : undefined} onClick={() => setTab('gear')}><IconGear />Gear</button>
      </nav>
    </div>
  )
}
