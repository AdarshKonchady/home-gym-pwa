import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { db, importAll, isPersisted, patchSettings, requestPersistence, saveBackup } from '../db'
import { say, setVoiceEnabled } from '../lib/voice'
import {
  allPowerblockSettings, BAR_GUESS_KG, pbMicroOf, barLoads, BUILT_IN_GEAR, EZ_GUESS_KG, handleLoads, plateKeys, plateKg, plateLabel, powerblockGaps,
} from '../domain/equipment'
import { CARE_PHASES } from '../domain/program'
import type { CustomGear, Settings } from '../domain/types'
import { goBack, navigate } from '../lib/router'
import { DEFAULT_TEXT_SIZE, readTextSize, saveTextSize, stepTextSize, TEXT_SIZES } from '../lib/textSize'
import { AppearanceCard } from './Appearance'
import { PlacesCard } from './Places'
import { IconBack, IconChevron, IconSound } from './Icons'

const check = { width: 22, height: 22, accentColor: 'var(--accent)', flexShrink: 0 } as const
const fmt = (n: number) => String(Math.round(n * 100) / 100)
const field = { background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 10, minHeight: 44, padding: '0 10px', fontSize: '1.0625rem', color: 'var(--text)' } as const

/** Back button + title row for full-screen sub-screens. */
export function SubHeader({ title, onBack, top }: { title: string; onBack: () => void; /** Also in the sidebar, so wide screens don't need a way back. */ top?: boolean }) {
  return (
    <div className={top ? 'between phone-only' : 'between'}>
      <button className="btn icon" onClick={onBack} aria-label="Back"><IconBack /></button>
      <div style={{ fontWeight: 600 }}>{title}</div>
      <div style={{ width: 44 }} />
    </div>
  )
}

function Counter({ label, value, onChange, min = 0, max = 99 }: { label: string; value: number; onChange: (v: number) => void; min?: number; max?: number }) {
  return (
    <div className="row">
      <button className="btn icon" style={{ background: 'var(--card-2)' }} aria-label={`Fewer ${label}`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))}>−</button>
      <span style={{ width: 24, textAlign: 'center', fontWeight: 700 }} aria-live="polite">{value}</span>
      <button className="btn icon" style={{ background: 'var(--card-2)' }} aria-label={`More ${label}`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))}>+</button>
    </div>
  )
}

export function LinkRow({ to, children, sub }: { to: string; children: ReactNode; sub?: ReactNode }) {
  return (
    <button className="between" onClick={() => navigate(to)} style={{ background: 'none', border: 0, padding: 0, minHeight: 44, textAlign: 'left', width: '100%', gap: 12 }}>
      <span style={{ minWidth: 0 }}><span style={{ display: 'block', fontSize: '1rem' }}>{children}</span>{sub && <span className="small muted">{sub}</span>}</span>
      <span style={{ transform: 'rotate(-90deg)', display: 'inline-flex', flexShrink: 0 }}><IconChevron /></span>
    </button>
  )
}

export function SetupScreen({ settings, firstRun }: { settings: Settings; firstRun?: boolean }) {
  const [s, setS] = useState<Settings>(settings)
  const [msg, setMsg] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  // every change is saved straight away (first run too), so the add-plate and add-equipment screens see it
  const update = (patch: Partial<Settings>) => {
    setS((cur) => ({ ...cur, ...patch }))
    void patchSettings(patch)
  }
  useEffect(() => { setS(settings) }, [settings])
  const micro = s.pbMicro ?? null
  const all = allPowerblockSettings(s.pbStage).filter((v) => micro == null || pbMicroOf(v) === micro)
  const gaps = powerblockGaps(s.pbStage, s.pbHidden, micro)
  const keys = plateKeys(s.plates)
  const totalKg = keys.reduce((t, k) => t + plateKg(k) * (s.plates[k] ?? 0), 0)
  const bar = barLoads(s.plates)
  const phase = CARE_PHASES.find((p) => p.id === s.carePhase)

  const [persisted, setPersisted] = useState<boolean | null>(null)
  useEffect(() => { void isPersisted().then(setPersisted) }, [])
  const lastBackup = useLiveQuery(async () => (await db.kv.get('lastBackupAt'))?.value as number | undefined, [])
  const doExport = async () => {
    const r = await saveBackup()
    if (r) setMsg(r === 'shared' ? 'Backup saved.' : 'Backup downloaded.')
  }
  const doImport = async (f: File) => {
    try {
      await importAll(await f.text())
      setMsg('Backup restored.')
    } catch {
      setMsg('That file is not a valid backup.')
    }
  }
  const [textSize, setTextSize] = useState(readTextSize)
  const changeText = (dir: 1 | -1) => { const n = stepTextSize(textSize, dir); setTextSize(n); saveTextSize(n) }
  const togglePb = (v: number) => update({ pbHidden: s.pbHidden.includes(v) ? s.pbHidden.filter((x) => x !== v) : [...s.pbHidden, v] })

  return (
    <main className="screen flow">
      <div>
        {firstRun && <div className="eyebrow">Step 1 of 1</div>}
        <h1 style={{ fontSize: '1.875rem' }}>{firstRun ? 'Your equipment' : 'Gear & settings'}</h1>
        <div className="eyebrow" style={{ marginTop: 4 }}>The planner only picks moves your gear supports.</div>
      </div>

      {!firstRun && <PlacesCard settings={s} />}

      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2>PowerBlock Elite EXP</h2>
        <div className="seg" role="group" aria-label="PowerBlock stage">
          {([1, 2, 3] as const).map((n) => <button key={n} aria-pressed={s.pbStage === n} onClick={() => update({ pbStage: n })}>Stage {n}</button>)}
        </div>
        <div className="small" style={{ fontWeight: 600 }}>Micro weights (the 2.5 lb pieces inside each handle)</div>
        <div className="seg" role="group" aria-label="Micro weights in each handle">
          {([0, 1, 2] as const).map((n) => <button key={n} aria-pressed={micro === n} onClick={() => update({ pbMicro: n, pbMicroPicked: true })}>Leave {n} in</button>)}
          <button aria-pressed={micro == null} onClick={() => update({ pbMicro: null, pbMicroPicked: true })}>Change</button>
        </div>
        <div className="small muted">{micro == null
          ? 'Any setting: the app tells you when to add or take out micro weights.'
          : `Leave ${micro} in each handle, so only the pin moves between sets and workouts.`}</div>
        <div className="small muted">{all.length} settings per hand. Tap one you can't use to hide it.</div>
        <div role="group" aria-label="PowerBlock settings in pounds" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(3.5rem, 1fr))', gap: 6 }}>
          {all.map((v) => {
            const on = !s.pbHidden.includes(v)
            return (
              <button key={v} aria-pressed={on} onClick={() => togglePb(v)} aria-label={`${v} pounds, ${on ? 'in use' : 'hidden'}`}
                style={{ minHeight: 44, borderRadius: 10, fontWeight: 600, fontSize: '1rem', border: on ? '1px solid var(--line-2)' : '1px dashed var(--line-2)', background: on ? 'var(--card-2)' : 'transparent', color: on ? 'var(--text)' : 'var(--faint)', textDecoration: on ? undefined : 'line-through' }}>{v}</button>
            )
          })}
        </div>
        <div className="small muted">lb{micro != null ? ' · 10 lb steps' : gaps.length ? ` · gaps of more than 2.5 lb at ${gaps.join(', ')}` : ' · 2.5 lb steps all the way'}</div>
      </div>

      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div className="between"><h2>Plates</h2><span className="small muted">{fmt(totalKg)} kg total</span></div>
        {keys.map((k) => (
          <div key={k} className="between">
            <span style={{ fontSize: '1rem' }}>{plateLabel(k)}</span>
            <Counter label={`${plateLabel(k)} plates`} value={s.plates[k] ?? 0} onChange={(n) => {
              const plates = { ...s.plates, [k]: n }
              if (n === 0 && !['2.5', '5'].includes(k)) delete plates[k]
              update({ plates })
            }} />
          </div>
        ))}
        <button className="btn ghost" style={{ borderStyle: 'dashed', borderColor: 'var(--line-2)' }} onClick={() => navigate('/gear/plates/new')}>+ Add a plate size (any weight, kg or lb)</button>
        <div className="small muted">Bar loads: {bar.length > 1 ? bar.slice(1).map((b) => `+${fmt(b)}`).join(', ') + ' kg' : 'add plates in pairs'}</div>
      </div>

      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2>Bars and handles</h2>
        {([['bar', 'barKg', 'Straight bar', BAR_GUESS_KG], ['ez', 'ezKg', 'EZ curl bar', EZ_GUESS_KG]] as const).map(([gid, key, label, guess]) => {
          const owned = s.gear[gid] !== false
          return (
            <div key={key} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label className="toggle" style={{ fontSize: '1rem' }}>
                <span>{label}</span>
                <input type="checkbox" checked={owned} onChange={(e) => update({ gear: { ...s.gear, [gid]: e.target.checked } })} style={check} />
              </label>
              {owned && (
                <div className="between">
                  <label htmlFor={key} className="small" style={{ color: s[key] == null ? 'var(--rest)' : 'var(--muted)' }}>
                    {s[key] == null ? `Not weighed · using ${guess} kg as a guess` : `Weighs ${s[key]} kg`}
                  </label>
                  <input id={key} type="number" inputMode="decimal" min={0} step={0.5} placeholder={`${guess} kg?`} value={s[key] ?? ''} style={{ width: 92 }}
                    onChange={(e) => update({ [key]: e.target.value === '' ? null : Number(e.target.value) } as Partial<Settings>)} />
                </div>
              )}
            </div>
          )
        })}
        <div className="between">
          <div>
            <div style={{ fontSize: '1rem' }}>Spin-lock handles</div>
            <div className="small muted">{s.handles === 0 ? 'None' : s.handles === 1 ? 'One handle · plates on one end' : `Pair · plates split between them, up to ${fmt(Math.max(0, ...handleLoads(s.plates, 2)))} kg each`}</div>
          </div>
          <Counter label="handles" value={s.handles} max={2} onChange={(handles) => update({ handles })} />
        </div>
        <div className="small muted">To weigh a bar, step on a bathroom scale holding it and subtract your own weight. Until then lifts show as "Bar + 5 kg" and charts use the guess.</div>
      </div>

      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <h2>Stations</h2>
        {BUILT_IN_GEAR.map((g) => (
          <label key={g.id} className="toggle" style={{ alignItems: 'flex-start', gap: 12, minHeight: 44 }}>
            <span><span style={{ display: 'block', fontSize: '1rem' }}>{g.name}</span><span className="small muted">{g.detail}</span></span>
            <input type="checkbox" checked={s.gear[g.id] !== false} onChange={(e) => update({ gear: { ...s.gear, [g.id]: e.target.checked } })} style={{ ...check, marginTop: 2 }} />
          </label>
        ))}
        {s.customGear.map((g) => (
          <LinkRow key={g.id} to={`/gear/item/${encodeURIComponent(g.id)}`} sub={s.gear[g.id] === false ? 'Not in use' : 'Custom exercises can use it'}>{g.name}</LinkRow>
        ))}
        <button className="btn ghost" style={{ borderStyle: 'dashed', borderColor: 'var(--line-2)', marginTop: 4 }} onClick={() => navigate('/gear/add')}>+ Add equipment</button>
        <div className="small muted">Moves that need something you've switched off are swapped for ones you can do.</div>
      </div>

      {!firstRun && (
        <div className="card">
          <LinkRow to="/program/days" sub={`${s.trainDays.length} training days${s.foosballDays.length ? ` · ${s.foosballDays.length} foosball ${s.foosballDays.length === 1 ? 'night' : 'nights'}` : ''}`}>Training days and foosball nights</LinkRow>
        </div>
      )}

      <div className="card">
        <div className="between"><h2>Default session length</h2><span style={{ fontWeight: 700 }}>{s.defaultMinutes} min</span></div>
        <div className="presets" role="group" aria-label="Quick lengths">
          {[20, 25, 30, 45, 60].map((m) => (
            <button key={m} type="button" className={`chip preset${m === s.defaultMinutes ? ' on' : ''}`} aria-pressed={m === s.defaultMinutes} onClick={() => update({ defaultMinutes: m })}>{m}</button>
          ))}
        </div>
        <input type="range" min={20} max={120} step={5} value={s.defaultMinutes} onChange={(e) => update({ defaultMinutes: Number(e.target.value) })} aria-label="Default session length in minutes" style={{ marginTop: 8 }} />
        <div className="small muted">Workouts are built for 20–30 minutes; longer days add sets and extras. You can change it for any single day from the Today screen.</div>
      </div>

      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div className="between">
          <h2>Text size</h2>
          <div className="row">
            <button className="btn icon" style={{ background: 'var(--card-2)', fontSize: '0.875rem' }} aria-label="Smaller text" disabled={textSize <= TEXT_SIZES[0]} onClick={() => changeText(-1)}>A−</button>
            <span style={{ minWidth: '3.5rem', textAlign: 'center', fontWeight: 700 }} aria-live="polite">{textSize}%</span>
            <button className="btn icon" style={{ background: 'var(--card-2)', fontSize: '1.125rem' }} aria-label="Larger text" disabled={textSize >= TEXT_SIZES[TEXT_SIZES.length - 1]} onClick={() => changeText(1)}>A+</button>
          </div>
        </div>
        <div className="small muted">On top of your phone's own text size.{textSize !== DEFAULT_TEXT_SIZE && <> <button className="link-btn" style={{ minHeight: 0, padding: 0 }} onClick={() => { setTextSize(DEFAULT_TEXT_SIZE); saveTextSize(DEFAULT_TEXT_SIZE) }}>Reset to {DEFAULT_TEXT_SIZE}%</button></>}</div>
      </div>

      <AppearanceCard />

      <label className="card toggle">
        <span className="row"><IconSound on={s.sound} /> Sound cues (tempo and rest beeps)</span>
        <input type="checkbox" checked={s.sound} onChange={(e) => update({ sound: e.target.checked })} style={check} />
      </label>

      <label className="card toggle">
        <span>Voice cues (set intros, rep counts, rest countdown)</span>
        <input type="checkbox" checked={s.voice} onChange={(e) => { update({ voice: e.target.checked }); setVoiceEnabled(e.target.checked); if (e.target.checked) say('Voice cues on') }} style={check} />
      </label>

      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <label className="toggle" style={{ alignItems: 'flex-start', gap: 12 }}>
          <span>
            <span style={{ display: 'block', fontWeight: 600 }}>Triceps care</span>
            <span className="small muted">Short elbow-friendly routines on rest days, a pre-foosball warm-up, pain checks, and gentler swaps for dips and skull crushers.</span>
          </span>
          <input type="checkbox" checked={s.care} onChange={(e) => update({ care: e.target.checked, carePhaseSince: e.target.checked && s.carePhaseSince == null ? Date.now() : s.carePhaseSince })} style={{ ...check, marginTop: 2 }} />
        </label>
        {s.care && !firstRun && phase && <LinkRow to="/care" sub={phase.what}>Phase: {phase.name}</LinkRow>}
      </div>

      {firstRun ? (
        <button className="btn primary" onClick={() => patchSettings({ setupDone: true })}>Continue</button>
      ) : (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h2>Your data</h2>
          <div className="small muted">Workouts are stored on this device only.</div>
          <div className="between small">
            <span>Storage</span>
            {persisted ? <span style={{ color: 'var(--accent)' }}>Protected from clean-up</span>
              : <button className="btn" style={{ minHeight: 36 }} onClick={async () => setPersisted(await requestPersistence())}>{persisted === false ? 'Not protected — protect' : 'Checking…'}</button>}
          </div>
          {persisted === false && <div className="small muted">On iPhone, adding the app to your Home Screen keeps its data safe.</div>}
          <div className="between small"><span>Last backup</span><span className="muted">{lastBackup ? new Date(lastBackup).toLocaleDateString() : 'never'}</span></div>
          <div className="row">
            <button className="btn" style={{ flex: 1 }} onClick={doExport}>Back up</button>
            <button className="btn" style={{ flex: 1 }} onClick={() => fileRef.current?.click()}>Restore</button>
            <input ref={fileRef} type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && doImport(e.target.files[0])} />
          </div>
          {msg && <div className="small" role="status">{msg}</div>}
        </div>
      )}
    </main>
  )
}

const KG_SIZES = [0.5, 1.25, 2.5, 5, 10, 15, 20]
const LB_SIZES = [2.5, 5, 10, 25, 35, 45]

/** /gear/plates/new — add plates of any size, in kg or lb. */
export function AddPlate({ settings }: { settings: Settings }) {
  const [unit, setUnit] = useState<'kg' | 'lb'>('kg')
  const [size, setSize] = useState<number | ''>('')
  const [count, setCount] = useState(2)
  const key = size === '' || !(size > 0) ? null : unit === 'kg' ? String(size) : `${size}lb`
  const owned = key ? settings.plates[key] ?? 0 : 0
  const back = () => goBack('/gear')
  const save = async () => {
    if (!key) return
    await patchSettings({ plates: { ...settings.plates, [key]: owned + count } })
    back()
  }
  return (
    <main className="screen">
      <SubHeader title="Add plates" onBack={back} />
      <h1 style={{ fontSize: '1.75rem' }}>What size?</h1>
      <div className="seg" role="group" aria-label="Unit">
        <button aria-pressed={unit === 'kg'} onClick={() => { setUnit('kg'); setSize('') }}>Kilograms</button>
        <button aria-pressed={unit === 'lb'} onClick={() => { setUnit('lb'); setSize('') }}>Pounds</button>
      </div>
      <div role="group" aria-label="Common sizes" style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {(unit === 'kg' ? KG_SIZES : LB_SIZES).map((v) => <button key={v} className="chip" aria-pressed={size === v} style={size === v ? { borderColor: 'var(--accent)', color: 'var(--accent)' } : undefined} onClick={() => setSize(v)}>{v} {unit}</button>)}
      </div>
      <label className="card between" style={{ fontSize: '1rem' }}>
        <span>Or type a size</span>
        <span className="row" style={{ gap: 6 }}>
          <input type="number" inputMode="decimal" min={0} step={0.25} value={size} onChange={(e) => setSize(e.target.value === '' ? '' : Number(e.target.value))} style={{ width: 90 }} aria-label={`Plate size in ${unit}`} />
          <span className="muted">{unit}</span>
        </span>
      </label>
      <div className="card between">
        <div>
          <div style={{ fontSize: '1rem' }}>How many?</div>
          <div className="small muted">{owned ? `You already list ${owned}` : 'Pairs let you load a bar evenly'}</div>
        </div>
        <Counter label="plates" value={count} min={1} max={20} onChange={setCount} />
      </div>
      <button className="btn primary" onClick={save} disabled={!key}>{key ? `Add ${count} × ${plateLabel(key)}` : 'Pick a size'}</button>
    </main>
  )
}

/** /gear/add — add a piece of equipment by name. */
export function AddGear({ settings }: { settings: Settings }) {
  const [name, setName] = useState('')
  const back = () => goBack('/gear')
  const save = async () => {
    const n = name.trim()
    if (!n) return
    const slug = n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item'
    let id = `custom-${slug}`
    for (let i = 2; settings.customGear.some((g) => g.id === id); i++) id = `custom-${slug}-${i}`
    await patchSettings({ customGear: [...settings.customGear, { id, name: n }] })
    back()
  }
  return (
    <main className="screen">
      <SubHeader title="Add equipment" onBack={back} />
      <h1 style={{ fontSize: '1.75rem' }}>What else do you have?</h1>
      <label className="card small muted" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        Name
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Resistance bands, dip belt, landmine"
          onKeyDown={(e) => { if (e.key === 'Enter') void save() }} style={field} />
      </label>
      <div className="small muted">When you create a custom exercise on the Program tab, you can say it needs this. If you later switch it off, that exercise is swapped out.</div>
      <button className="btn primary" onClick={save} disabled={!name.trim()}>Add {name.trim() || 'equipment'}</button>
    </main>
  )
}

/** /gear/item/:id — rename, switch off or remove a piece of custom equipment. */
export function GearItem({ settings, id }: { settings: Settings; id: string }) {
  const item = settings.customGear.find((g) => g.id === id)
  const [name, setName] = useState(item?.name ?? '')
  const back = () => goBack('/gear')
  if (!item) {
    return (
      <main className="screen">
        <SubHeader title="Equipment" onBack={back} />
        <h1 style={{ fontSize: '1.75rem' }}>Not found</h1>
        <div className="card dashed small muted">This equipment isn't in your list any more.</div>
        <button className="btn" onClick={back}>Back to Gear</button>
      </main>
    )
  }
  const rename = () => {
    const n = name.trim()
    return n && n !== item.name ? patchSettings({ customGear: settings.customGear.map((x): CustomGear => (x.id === id ? { ...x, name: n } : x)) }) : Promise.resolve()
  }
  const owned = settings.gear[id] !== false
  const remove = async () => {
    const gear = { ...settings.gear }
    delete gear[id]
    await patchSettings({ gear, customGear: settings.customGear.filter((x) => x.id !== id) })
    back()
  }
  return (
    <main className="screen">
      <SubHeader title="Equipment" onBack={back} />
      <h1 style={{ fontSize: '1.75rem' }}>{item.name}</h1>
      <label className="card small muted" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        Name
        <input value={name} onChange={(e) => setName(e.target.value)} onBlur={() => void rename()} style={field} />
      </label>
      <label className="card toggle">
        <span><span style={{ display: 'block', fontSize: '1rem' }}>In use</span><span className="small muted">Switch off while it's lent out or broken</span></span>
        <input type="checkbox" checked={owned} onChange={(e) => void patchSettings({ gear: { ...settings.gear, [id]: e.target.checked } })} style={check} />
      </label>
      <button className="btn danger" onClick={remove}>Remove {item.name}</button>
      <button className="btn primary" onClick={async () => { await rename(); back() }}>Done</button>
    </main>
  )
}
