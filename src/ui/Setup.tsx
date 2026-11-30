import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { db, importAll, isPersisted, requestPersistence, saveBackup, saveSettings } from '../db'
import { say, setVoiceEnabled } from '../lib/voice'
import { barLoads, powerblockSettings } from '../domain/equipment'
import type { Settings } from '../domain/types'
import { IconSound } from './Icons'

const PLATE_SIZES = ['1.25', '2.5', '5', '10']

export function SetupScreen({ settings, firstRun }: { settings: Settings; firstRun?: boolean }) {
  const [s, setS] = useState<Settings>(settings)
  const [msg, setMsg] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const update = (patch: Partial<Settings>) => {
    const next = { ...s, ...patch }
    setS(next)
    if (!firstRun) void saveSettings(next)
  }
  const pb = powerblockSettings(s.pbStage)
  const totalKg = Object.entries(s.plates).reduce((t, [k, n]) => t + Number(k) * n, 0)
  const bar = barLoads(s.plates)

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

  return (
    <main className="screen">
      <div>
        {firstRun && <div className="eyebrow">Step 1 of 1</div>}
        <h1 style={{ fontSize: 28 }}>{firstRun ? 'Your equipment' : 'Gear & settings'}</h1>
        <div className="eyebrow" style={{ marginTop: 4 }}>The planner only uses what you list here.</div>
      </div>

      <div className="card">
        <h2>PowerBlock Elite EXP</h2>
        <div className="seg" style={{ marginTop: 10 }} role="group" aria-label="PowerBlock stage">
          {([1, 2, 3] as const).map((n) => <button key={n} aria-pressed={s.pbStage === n} onClick={() => update({ pbStage: n })}>Stage {n}</button>)}
        </div>
        <div className="small muted" style={{ marginTop: 8 }}>{pb[0]}–{pb[pb.length - 1]} lb per hand · 2.5 lb steps</div>
      </div>

      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div className="between"><h2>Plates</h2><span className="small muted">{totalKg} kg total</span></div>
        {PLATE_SIZES.map((k) => (
          <div key={k} className="between">
            <span style={{ fontSize: 14 }}>{k} kg</span>
            <div className="row">
              <button className="btn icon" style={{ background: 'var(--card-2)' }} aria-label={`Fewer ${k} kg plates`} onClick={() => update({ plates: { ...s.plates, [k]: Math.max(0, (s.plates[k] ?? 0) - 1) } })}>−</button>
              <span style={{ width: 20, textAlign: 'center', fontWeight: 700 }}>{s.plates[k] ?? 0}</span>
              <button className="btn icon" style={{ background: 'var(--card-2)' }} aria-label={`More ${k} kg plates`} onClick={() => update({ plates: { ...s.plates, [k]: (s.plates[k] ?? 0) + 1 } })}>+</button>
            </div>
          </div>
        ))}
        <div className="small muted">Bar loads available: {bar.map((b) => `+${b}`).join(', ')} kg</div>
      </div>

      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2>Bars</h2>
        {([['barKg', 'Straight bar'], ['ezKg', 'EZ curl bar']] as const).map(([key, label]) => (
          <div key={key} className="between">
            <div>
              <label htmlFor={key} style={{ fontSize: 14 }}>{label}</label>
              <div className="small" style={{ color: s[key] == null ? 'var(--rest)' : 'var(--muted)', marginTop: 2 }}>{s[key] == null ? 'Weight unknown' : `${s[key]} kg`}</div>
            </div>
            <input id={key} type="number" inputMode="decimal" min={0} step={0.5} placeholder="kg" value={s[key] ?? ''}
              onChange={(e) => update({ [key]: e.target.value === '' ? null : Number(e.target.value) } as Partial<Settings>)} />
          </div>
        ))}
        <div className="small muted">To weigh a bar: step on a bathroom scale holding it, then subtract your own weight. Until then, lifts show as "Bar + 5 kg".</div>
      </div>

      <div className="card">
        <div className="between"><h2>Default session length</h2><span style={{ fontWeight: 700 }}>{s.defaultMinutes} min</span></div>
        <input type="range" min={20} max={120} step={5} value={s.defaultMinutes} onChange={(e) => update({ defaultMinutes: Number(e.target.value) })} aria-label="Default session length in minutes" style={{ marginTop: 8 }} />
        <div className="small muted">You can change it for any single day from the Today screen.</div>
      </div>

      <label className="card toggle">
        <span className="row"><IconSound on={s.sound} /> Sound cues (tempo and rest beeps)</span>
        <input type="checkbox" checked={s.sound} onChange={(e) => update({ sound: e.target.checked })} style={{ width: 22, height: 22, accentColor: 'var(--accent)' }} />
      </label>

      <label className="card toggle" style={{ alignItems: 'flex-start', gap: 12 }}>
        <span>
          <span style={{ display: 'block', fontWeight: 600 }}>Triceps care</span>
          <span className="small muted">Adds a ~20-minute routine (3× a week) and a 4-minute pre-foosball warm-up on Today, a pain check after each one, swaps dips for close-grip push-ups, and keeps triceps sets 2+ reps short of failure. Turn off once you've been pain-free for 2 weeks.</span>
        </span>
        <input type="checkbox" checked={s.care} onChange={(e) => update({ care: e.target.checked })} style={{ width: 22, height: 22, accentColor: 'var(--accent)', flexShrink: 0, marginTop: 2 }} />
      </label>

      <label className="card toggle">
        <span>Voice cues (set intros, rep counts, rest countdown)</span>
        <input type="checkbox" checked={s.voice} onChange={(e) => { update({ voice: e.target.checked }); setVoiceEnabled(e.target.checked); if (e.target.checked) say('Voice cues on') }} style={{ width: 22, height: 22, accentColor: 'var(--accent)', flexShrink: 0 }} />
      </label>

      <div className="small muted">Also used: adjustable bench with leg attachment, power tower, squat stands.</div>

      {firstRun ? (
        <button className="btn primary" onClick={() => saveSettings({ ...s, setupDone: true })}>Continue</button>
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
