import { useEffect, useState } from 'react'
import { addPasskey, canPasskey, passkeys, removePasskey, signIn, signInPasskey, signOutOthers, type Outcome, type PasskeyRow } from '../store'
import { Card } from './parts'

const day = (ms: number) => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
const device = () => { const u = navigator.userAgent; return /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android phone' : /Mac/.test(u) ? 'Mac' : 'Computer' }
const freeName = (keys: PasskeyRow[]) => { const d = device(); let n = d; for (let i = 2; keys.some((k) => k.name === n); i++) n = `${d} ${i}`; return n }
const red = { color: 'var(--danger)' }

/** Passkeys: the list, adding and removing them, and signing out everywhere else. */
export function Passkeys() {
  const [keys, setKeys] = useState<PasskeyRow[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [name, setName] = useState<string | null>(null)
  const [sure, setSure] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  /** What to repeat once you've confirmed it's you. */
  const [again, setAgain] = useState<{ run: () => Promise<Outcome>; done: string } | null>(null)
  const [pw, setPw] = useState('')
  const load = async () => { const k = await passkeys(); setFailed(!k); if (k) setKeys(k) }
  useEffect(() => { void load() }, [])

  const go = async (run: () => Promise<Outcome>, done: string) => {
    setBusy(true); setMsg(null)
    const r = await run()
    setBusy(false)
    if (!r.ok && r.confirm) { setAgain({ run, done }); return }
    setAgain(null); setSure(null)
    setMsg(r.ok ? { text: done } : { text: r.error, bad: true })
    if (r.ok) { setName(null); await load() }
  }
  const confirm = async (how: () => Promise<string | null>) => {
    setBusy(true); setMsg(null)
    const e = await how()
    setPw(''); setBusy(false)
    if (e) setMsg({ text: e, bad: true }); else if (again) await go(again.run, again.done)
  }
  const label = name ?? freeName(keys ?? [])

  return (
    <Card title="Passkeys">
      <div className="small muted">Sign in with your face, fingerprint or screen lock instead of the password. Add as many as you like, even several on one phone.</div>
      {failed && !keys && <div className="small muted">Could not load your passkeys. <button className="btn" onClick={() => void load()}>Try again</button></div>}
      {keys?.map((k) => (
        <div key={k.ref} style={{ display: 'flex', alignItems: 'center', gap: 12, justifyContent: 'space-between' }}>
          <div style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
            <strong>{k.name}</strong>{k.current && <span className="small muted"> · in use now</span>}
            <div className="small muted">Added {day(k.createdAt)}{k.lastUsed ? ` · last used ${day(k.lastUsed)}` : ''}</div>
          </div>
          <button className={`btn${sure === k.ref ? ' danger' : ''}`} disabled={busy} aria-label={sure === k.ref ? `Confirm removing ${k.name}` : `Remove ${k.name}`}
            onClick={() => { if (sure === k.ref) void go(() => removePasskey(k.ref), `${k.name} removed. Any device signed in with it is signed out.`); else setSure(k.ref) }}>{sure === k.ref ? 'Really remove' : 'Remove'}</button>
        </div>
      ))}
      {again ? (
        <form style={{ display: 'flex', flexDirection: 'column', gap: 10 }} onSubmit={(e) => { e.preventDefault(); if (pw && !busy) void confirm(() => signIn(pw)) }}>
          <strong>Confirm it’s you</strong>
          {canPasskey() && !!keys?.length && <button type="button" className="btn primary" disabled={busy} onClick={() => void confirm(signInPasskey)}>Use a passkey</button>}
          <input type="text" name="username" autoComplete="username" value="me" readOnly hidden />
          <label className="field">Password<input type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} /></label>
          <button className="btn" disabled={!pw || busy}>Continue</button>
          <button type="button" className="btn" disabled={busy} onClick={() => setAgain(null)}>Cancel</button>
        </form>
      ) : (
        <>
          {canPasskey() && keys && (
            <form style={{ display: 'flex', flexDirection: 'column', gap: 10 }} onSubmit={(e) => { e.preventDefault(); const n = label.trim(); if (n && !busy) void go(() => addPasskey(n), `${n} added.`) }}>
              <label className="field">Name for a new passkey<input value={label} maxLength={40} onChange={(e) => setName(e.target.value)} /></label>
              <button className="btn primary" disabled={!label.trim() || busy}>Add a passkey</button>
            </form>
          )}
          {!canPasskey() && <div className="small muted">Open health.adarshkonchady.com on a device that supports passkeys to add one.</div>}
          <button className="btn" disabled={busy} onClick={() => void go(signOutOthers, 'Every other device is signed out.')}>Sign out all other devices</button>
        </>
      )}
      {msg && <div role={msg.bad ? 'alert' : 'status'} className="small" style={msg.bad ? red : undefined}>{msg.text}</div>}
    </Card>
  )
}
