import { useState } from 'react'
import { canDo, gearName, missingGear } from '../domain/equipment'
import { ALL_EXERCISES, exercise, hasExercise } from '../domain/exercises'
import { GUIDES } from '../domain/guide'
import { placeName } from '../domain/places'
import { MUSCLES } from '../domain/volume'
import type { Exercise, Muscle, Settings } from '../domain/types'
import { Demo } from '../demo/Demo'
import { goBack, navigate } from '../lib/router'
import { SubHeader } from './Setup'

const PLAIN: Record<Muscle, string> = {
  chest: 'chest', back: 'back', shoulders: 'shoulders', reardelts: 'back of the shoulders', biceps: 'biceps (front of the upper arm)',
  triceps: 'triceps (back of the upper arm)', forearms: 'forearms', quads: 'front of the thighs', hamstrings: 'back of the thighs',
  glutes: 'glutes (bottom)', calves: 'calves', abs: 'abs',
}
const GROUPS: { id: string; label: string; has: Muscle[] }[] = [
  { id: 'all', label: 'All', has: MUSCLES.map(([m]) => m) },
  { id: 'arms', label: 'Arms', has: ['biceps', 'triceps', 'forearms'] },
  { id: 'legs', label: 'Legs', has: ['quads', 'hamstrings', 'glutes', 'calves'] },
  { id: 'chest', label: 'Chest & shoulders', has: ['chest', 'shoulders', 'reardelts'] },
  { id: 'back', label: 'Back', has: ['back'] },
  { id: 'abs', label: 'Abs', has: ['abs'] },
]
const list = (ms: Muscle[]) => ms.map((m) => PLAIN[m]).join(', ')

export const movePath = (id: string) => `/moves/${encodeURIComponent(id)}`

function MoveRow({ ex, settings }: { ex: Exercise; settings: Settings }) {
  const miss = missingGear(ex, settings)
  return (
    <button className="card tight ex-row row-btn" onClick={() => navigate(movePath(ex.id))}>
      <span className="thumb"><Demo demo={ex.demo} ex={ex} still={0.35} label="" crop /></span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span className="name" style={{ display: 'block' }}>{ex.name}</span>
        <span className="sub" style={{ display: 'block' }}>{GUIDES[ex.id]?.what ?? list(ex.primary)}</span>
        {miss.length > 0 && <span className="small" style={{ color: 'var(--rest)' }}>Needs: {miss.map((g) => gearName(g, settings)).join(', ')}</span>}
      </span>
    </button>
  )
}

/** /moves — every move with a picture and one plain sentence. */
export function MoveLibrary({ settings }: { settings: Settings }) {
  const read = (k: string, or: string) => { try { return sessionStorage.getItem(k) ?? or } catch { return or } }
  const [group, setGroupState] = useState(() => read('learn:group', 'all'))
  const [q, setQ] = useState('')
  const setGroup = (id: string) => { setGroupState(id); try { sessionStorage.setItem('learn:group', id) } catch { /* ignore */ } }
  const has = (GROUPS.find((x) => x.id === group) ?? GROUPS[0]).has
  const words = q.trim().toLowerCase()
  const shown = ALL_EXERCISES
    .filter((e) => (words ? `${e.name} ${GUIDES[e.id]?.what ?? ''}`.toLowerCase().includes(words) : e.primary.some((m) => has.includes(m))))
    .sort((a, b) => Number(canDo(b, settings)) - Number(canDo(a, settings)))
  return (
    <main className="screen library">
      <SubHeader top title="Learn the moves" onBack={() => goBack('/')} />
      <h1 style={{ fontSize: '1.75rem' }}>What does it look like?</h1>
      <div className="small muted">Tap a move for a moving demo and steps. Moves you can do at {placeName(settings) === 'Home gym' ? 'home' : placeName(settings)} come first.</div>
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search, e.g. squat" aria-label="Search moves"
        style={{ background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 12, minHeight: 44, padding: '0 12px', fontSize: '1.0625rem', width: '100%' }} />
      {!words && (
        <div role="group" aria-label="Body part" style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {GROUPS.map((x) => <button key={x.id} className="chip" aria-pressed={group === x.id} style={group === x.id ? { borderColor: 'var(--accent)', color: 'var(--accent)' } : undefined} onClick={() => setGroup(x.id)}>{x.label}</button>)}
        </div>
      )}
      <div className="scroll">
        {shown.map((e) => <MoveRow key={e.id} ex={e} settings={settings} />)}
        {!shown.length && <div className="card dashed small muted">No move matches “{q}”.</div>}
      </div>
    </main>
  )
}

/** /moves/:id — moving demo, what it is, steps, the usual mistake and an easier version. */
export function MoveDetail({ settings, id }: { settings: Settings; id: string }) {
  const back = () => goBack('/moves')
  if (!hasExercise(id)) {
    return (
      <main className="screen">
        <SubHeader title="Move" onBack={back} />
        <h1 style={{ fontSize: '1.75rem' }}>Not found</h1>
        <button className="btn" onClick={() => navigate('/moves', { replace: true })}>All moves</button>
      </main>
    )
  }
  const ex = exercise(id)
  const guide = GUIDES[id]
  const miss = missingGear(ex, settings)
  const instead = ex.swaps.filter(hasExercise).map(exercise).filter((e) => canDo(e, settings))
  return (
    <main className="screen move">
      <SubHeader title="How to do it" onBack={back} />
      <h1 style={{ fontSize: '1.625rem' }}>{ex.name}</h1>
      <div className="card" style={{ padding: 0, overflow: 'hidden', flexShrink: 0 }}><Demo demo={ex.demo} ex={ex} detail label={`Animated demo: ${ex.name}`} /></div>
      {guide && <p style={{ margin: 0, fontSize: '1.0625rem' }}>{guide.what}</p>}
      <div className="small muted"><strong>Works:</strong> {list(ex.primary)}{ex.secondary.length > 0 && <><br /><strong>Also helps:</strong> {list(ex.secondary)}</>}</div>
      <div className="card">
        <h2>Step by step</h2>
        <ol style={{ margin: '8px 0 0', paddingLeft: 22, display: 'flex', flexDirection: 'column', gap: 8, lineHeight: 1.45 }}>
          {(guide?.steps ?? ex.cues).map((c) => <li key={c}>{c}</li>)}
        </ol>
      </div>
      {guide && <div className="card"><h2>Avoid</h2><div style={{ marginTop: 4 }}>{guide.avoid}</div></div>}
      {guide?.easier && <div className="card good"><h2>Too hard?</h2><div style={{ marginTop: 4 }}>{guide.easier}</div></div>}
      {miss.length > 0 && (
        <div className="card" style={{ borderColor: 'color-mix(in srgb, var(--rest) 40%, transparent)' }}>
          <h2>Not at {placeName(settings)}</h2>
          <div className="small muted" style={{ marginTop: 4 }}>It needs: {miss.map((g) => gearName(g, settings)).join(', ')}.</div>
        </div>
      )}
      {instead.length > 0 && (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <h2>Similar moves</h2>
          {instead.map((e) => <button key={e.id} className="link-btn" style={{ textAlign: 'left', padding: 0, minHeight: 44 }} onClick={() => navigate(movePath(e.id))}>{e.name} ›</button>)}
        </div>
      )}
    </main>
  )
}
