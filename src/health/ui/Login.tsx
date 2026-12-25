import { useState } from 'react'
import { canPasskey, signIn, signInPasskey, usedPasskey } from '../store'

export function Login() {
  const [pw, setPw] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const first = usedPasskey()
  const run = async (how: () => Promise<string | null>) => {
    if (busy) return
    setBusy(true); setErr(null)
    const r = await how()
    setBusy(false)
    if (r) { setErr(r); setPw('') }
  }
  const key = canPasskey() && <button type="button" className={`btn${first ? ' primary' : ''}`} disabled={busy} onClick={() => void run(signInPasskey)}>Sign in with a passkey</button>
  return (
    <main className="screen" style={{ justifyContent: 'center' }}>
      <h1>Sign in</h1>
      <p className="muted" style={{ margin: 0 }}>This is a private site.</p>
      {first && key}
      <form style={{ display: 'flex', flexDirection: 'column', gap: 12 }} onSubmit={(e) => { e.preventDefault(); if (pw) void run(() => signIn(pw)) }}>
        <input type="text" name="username" autoComplete="username" value="me" readOnly hidden />
        <label className="field">Password
          <input type="password" name="password" autoComplete="current-password" autoFocus={!first} value={pw} onChange={(e) => setPw(e.target.value)} aria-invalid={!!err} aria-describedby="login-error" />
        </label>
        <div id="login-error" role="alert" style={{ color: 'var(--danger)', minHeight: 22 }}>{err}</div>
        <button className={`btn${first ? '' : ' primary'}`} disabled={!pw || busy}>{busy ? 'Checking…' : 'Sign in'}</button>
      </form>
      {!first && key}
    </main>
  )
}
