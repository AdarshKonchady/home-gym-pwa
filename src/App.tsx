import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { DEFAULT_SETTINGS, loadSettings } from './db'
import type { Settings } from './domain/types'
import { loadActive, saveActive, type ActiveSession } from './session'
import { IconGear, IconProgram, IconProgress, IconToday } from './ui/Icons'
import { Player } from './ui/Player'
import { Program } from './ui/Program'
import { Progress } from './ui/Progress'
import { SetupScreen } from './ui/Setup'
import { TimePicker } from './ui/TimePicker'
import { Today } from './ui/Today'

type Tab = 'today' | 'program' | 'progress' | 'gear'

export default function App() {
  const settings = useLiveQuery(loadSettings, [])
  const [tab, setTab] = useState<Tab>('today')
  const [picker, setPicker] = useState(false)
  const [active, setActive] = useState<ActiveSession | null>(() => loadActive())

  useEffect(() => { saveActive(active) }, [active])

  if (!settings) return <div className="app" aria-busy="true" />
  const s: Settings = settings ?? DEFAULT_SETTINGS

  if (!s.setupDone) return <div className="app"><SetupScreen settings={s} firstRun /></div>
  if (active) return <div className="app"><Player active={active} setActive={setActive} settings={s} /></div>
  if (picker) return <div className="app"><TimePicker settings={s} onClose={() => setPicker(false)} /></div>

  return (
    <div className="app">
      {tab === 'today' && <Today settings={s} onPickTime={() => setPicker(true)} onStart={setActive} />}
      {tab === 'program' && <Program onPick={() => setTab('today')} />}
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
