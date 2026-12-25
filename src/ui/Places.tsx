import { useState } from 'react'
import { patchSettings } from '../db'
import { APARTMENT, currentPlace, HOME, PLACE_GEAR, placeName, rackAll } from '../domain/places'
import type { Place, Settings } from '../domain/types'
import { goBack, navigate, withQuery } from '../lib/router'
import { LinkRow, SubHeader } from './Setup'

const check = { width: 22, height: 22, accentColor: 'var(--accent)', flexShrink: 0 } as const
const field = { background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 10, minHeight: 44, padding: '0 10px', fontSize: '1.0625rem', color: 'var(--text)' } as const

export function placeSummary(p: Place): string {
  const d = p.dumbbells
  return [d ? `Dumbbells ${d.min}–${d.max} lb` : 'No dumbbells', ...PLACE_GEAR.filter((g) => g.id !== 'incline' && p.gear[g.id]).map((g) => g.name.toLowerCase())].join(', ')
}

/** "Training at" button on Today. */
export function PlaceChip({ settings }: { settings: Settings }) {
  return (
    <button className="card tight between place-chip" onClick={() => navigate(withQuery('sheet', 'place'))} aria-label={`Training at ${placeName(settings)}. Change gym`}>
      <span><span className="small muted">Training at </span><strong>{placeName(settings)}</strong></span>
      <span className="small" style={{ color: 'var(--accent)', flexShrink: 0 }}>Change ›</span>
    </button>
  )
}

/** Pick where you are today; the plan and weights follow. */
export function PlaceSheet({ settings }: { settings: Settings }) {
  const pick = async (id: string) => { await patchSettings({ placeId: id }); goBack('/') }
  const row = (id: string, name: string, sub: string) => (
    <button key={id} className="card tight focus-row" aria-current={settings.placeId === id ? 'true' : undefined} onClick={() => void pick(id)}>
      <span style={{ minWidth: 0 }}><strong>{name}</strong><span className="small muted" style={{ display: 'block' }}>{sub}</span></span>
      {settings.placeId === id && <span className="tag added">Here now</span>}
    </button>
  )
  return (
    <>
      <div className="sheet-backdrop" onClick={() => goBack('/')} />
      <div role="dialog" aria-modal="true" aria-label="Where are you training?" className="card sheet focus-sheet">
        <div className="between"><h2>Where are you training?</h2><button className="btn ghost" style={{ minHeight: 40 }} onClick={() => goBack('/')}>Close</button></div>
        <div className="small muted">Moves and weights switch to what that gym has. Your progress is kept.</div>
        {row(HOME, 'Home gym', 'Everything on the Gear tab')}
        {settings.places.map((p) => row(p.id, p.name, placeSummary(p)))}
        <div className="small muted">Edit or add gyms on the Gear tab.</div>
      </div>
    </>
  )
}

/** Gear tab card listing every gym. */
export function PlacesCard({ settings }: { settings: Settings }) {
  const here = currentPlace(settings)
  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <h2>Where you train</h2>
      <div className="seg" role="group" aria-label="Current gym" style={{ flexWrap: 'wrap' }}>
        <button aria-pressed={!here} onClick={() => void patchSettings({ placeId: HOME })}>Home gym</button>
        {settings.places.map((p) => <button key={p.id} aria-pressed={here?.id === p.id} onClick={() => void patchSettings({ placeId: p.id })}>{p.name}</button>)}
      </div>
      {settings.places.map((p) => <LinkRow key={p.id} to={`/gear/place/${encodeURIComponent(p.id)}`} sub={placeSummary(p)}>Edit {p.name}</LinkRow>)}
      <button className="btn ghost" style={{ borderStyle: 'dashed', borderColor: 'var(--line-2)' }} onClick={() => navigate('/gear/place/new')}>+ Add a gym (hotel, apartment, work)</button>
      <div className="small muted">The rest of this page is your home gym.</div>
    </div>
  )
}

/** /gear/place/new and /gear/place/:id */
export function PlaceEditor({ settings, id }: { settings: Settings; id: string }) {
  const isNew = id === 'new'
  const existing = settings.places.find((p) => p.id === id)
  const [p, setP] = useState<Place>(existing ?? { ...APARTMENT, id: '', name: '' })
  const back = () => goBack('/gear')
  if (!isNew && !existing) {
    return (
      <main className="screen">
        <SubHeader title="Gym" onBack={back} />
        <h1 style={{ fontSize: '1.75rem' }}>Not found</h1>
        <button className="btn" onClick={back}>Back to Gear</button>
      </main>
    )
  }
  const d = p.dumbbells
  const save = async () => {
    const name = p.name.trim()
    if (!name) return
    let pid = p.id
    if (isNew) {
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'gym'
      const used = (x: string) => x === HOME || x === 'new' || settings.places.some((q) => q.id === x)
      pid = slug
      for (let i = 2; used(pid); i++) pid = `${slug}-${i}`
    }
    const next = { ...p, id: pid, name }
    await patchSettings(isNew ? { places: [...settings.places, next], placeId: pid } : { places: settings.places.map((q) => (q.id === pid ? next : q)) })
    back()
  }
  const remove = async () => {
    await patchSettings({ places: settings.places.filter((q) => q.id !== p.id), ...(settings.placeId === p.id ? { placeId: HOME } : {}) })
    back()
  }
  const toggle = (gid: string, on: boolean) => setP({ ...p, gear: { ...p.gear, [gid]: on } })
  return (
    <main className="screen">
      <SubHeader title={isNew ? 'Add a gym' : 'Edit gym'} onBack={back} />
      <h1 style={{ fontSize: '1.75rem' }}>{isNew ? 'What does it have?' : existing!.name}</h1>
      <label className="card small muted" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        Name
        <input value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} placeholder="e.g. Hotel gym" style={field} />
      </label>
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <label className="toggle"><h2>Dumbbells</h2>
          <input type="checkbox" checked={!!d} onChange={(e) => setP({ ...p, dumbbells: e.target.checked ? { ...APARTMENT.dumbbells! } : null })} style={check} />
        </label>
        {d && (
          <>
            <div className="small" style={{ fontWeight: 600 }}>Heaviest pair</div>
            <div className="presets" role="group" aria-label="Heaviest dumbbells in pounds">
              {[20, 30, 40, 50, 75].map((m) => <button key={m} type="button" className={`chip preset${d.max === m ? ' on' : ''}`} aria-pressed={d.max === m} onClick={() => setP({ ...p, dumbbells: { ...d, max: m } })}>{m}</button>)}
            </div>
            <div className="small muted">Tap any weight the rack doesn't have.</div>
            <div role="group" aria-label="Dumbbells in pounds" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(3.5rem, 1fr))', gap: 6 }}>
              {rackAll(d).map((v) => {
                const on = !d.hidden.includes(v)
                return <button key={v} aria-pressed={on} aria-label={`${v} pounds, ${on ? 'on the rack' : 'missing'}`} onClick={() => setP({ ...p, dumbbells: { ...d, hidden: on ? [...d.hidden, v] : d.hidden.filter((x) => x !== v) } })}
                  style={{ minHeight: 44, borderRadius: 10, fontWeight: 600, fontSize: '1rem', border: on ? '1px solid var(--line-2)' : '1px dashed var(--line-2)', background: on ? 'var(--card-2)' : 'transparent', color: on ? 'var(--text)' : 'var(--faint)', textDecoration: on ? undefined : 'line-through' }}>{v}</button>
              })}
            </div>
          </>
        )}
      </div>
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <h2>Also there</h2>
        {PLACE_GEAR.filter((g) => g.id !== 'incline' || p.gear.bench).map((g) => (
          <label key={g.id} className="toggle" style={{ alignItems: 'flex-start', gap: 12, minHeight: 44 }}>
            <span><span style={{ display: 'block', fontSize: '1rem' }}>{g.name}</span><span className="small muted">{g.detail}</span></span>
            <input type="checkbox" checked={p.gear[g.id] === true} onChange={(e) => toggle(g.id, e.target.checked)} style={check} />
          </label>
        ))}
        {settings.customGear.map((g) => (
          <label key={g.id} className="toggle" style={{ minHeight: 44 }}><span>{g.name}</span>
            <input type="checkbox" checked={p.gear[g.id] === true} onChange={(e) => toggle(g.id, e.target.checked)} style={check} />
          </label>
        ))}
      </div>
      <button className="btn primary" onClick={() => void save()} disabled={!p.name.trim()}>{isNew ? 'Add and train here' : 'Save'}</button>
      {!isNew && <button className="btn danger" onClick={() => void remove()}>Remove {existing!.name}</button>}
    </main>
  )
}
