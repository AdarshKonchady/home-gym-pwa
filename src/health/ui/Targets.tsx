import { useState } from 'react'
import { goBack } from '../../lib/router'
import { SubHeader } from '../../ui/Setup'
import { AppearanceCard } from '../../ui/Appearance'
import { change, signOut, useHealth } from '../store'
import { Passkeys } from './Passkeys'
import { Card, Notices } from './parts'

/** /targets — settings: daily targets, appearance, passkeys and sign-out. */
export function Targets() {
  const { docs, status, pending } = useHealth()
  const p = docs.profile
  const [v, setV] = useState({ kcal: String(p.kcal), lo: String(p.proteinMin), hi: String(p.proteinMax), w: p.weightGoal ? String(p.weightGoal) : '', goals: p.goals.join('\n') })
  const [msg, setMsg] = useState<string | null>(null)
  const kcal = Number(v.kcal), lo = Number(v.lo), hi = Number(v.hi), w = v.w ? Number(v.w) : undefined
  const goals = v.goals.split('\n').map((x) => x.trim()).filter(Boolean)
  const wrong = !(kcal >= 1200 && kcal <= 6000) ? 'Calories must be between 1,200 and 6,000.' : !(lo >= 0 && hi >= lo && hi <= 500) ? 'Check the protein range.' : w != null && !(w >= 30 && w <= 300) ? 'Check the weight goal.' : goals.length > 10 || goals.some((g) => g.length > 200) ? 'Up to 10 short goals.' : null
  const f = (key: 'kcal' | 'lo' | 'hi' | 'w', label: string) => <label className="field">{label}<input inputMode="decimal" value={v[key]} onChange={(e) => setV({ ...v, [key]: e.target.value })} /></label>
  return (
    <main className="screen">
      <SubHeader top title="Settings" onBack={() => goBack('/hub')} />
      <h1 className="wide-title">Settings</h1>
      <Notices />
      <div className="cols even"><div className="col">
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}><h2>Daily targets</h2><div className="fields">{f('kcal', 'Calories')}{f('w', 'Weight goal (kg)')}{f('lo', 'Protein from (g)')}{f('hi', 'Protein to (g)')}</div></div>
      <label className="card field">Goals, one per line
        <textarea rows={4} value={v.goals} onChange={(e) => setV({ ...v, goals: e.target.value })} style={{ background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 10, padding: 10, fontSize: '1.0625rem', color: 'var(--text)', width: '100%', resize: 'vertical' }} />
      </label>
      {wrong && <div role="alert" style={{ color: 'var(--danger)' }}>{wrong}</div>}
      <button className="btn primary" disabled={!!wrong} onClick={() => { change({ type: 'profile.save', profile: { ...p, kcal, proteinMin: lo, proteinMax: hi, weightGoal: w, goals } }); goBack('/hub') }}>Save</button>
      </div><div className="col">
      <AppearanceCard />
      {status === 'ready' && <Passkeys />}
      {status === 'ready' && (
        <Card title="This device">
          <div className="small muted">Signing out removes your food and medical data from this device. Workouts stay on it. You stay signed in for 30 days.</div>
          {pending > 0 && <div className="small muted">{pending} {pending === 1 ? 'change is' : 'changes are'} still being saved.</div>}
          <button className="btn danger" onClick={async () => setMsg(await signOut())}>Sign out</button>
          {msg && <div role="alert" className="small" style={{ color: 'var(--danger)' }}>{msg}</div>}
        </Card>
      )}
      </div></div>
    </main>
  )
}
