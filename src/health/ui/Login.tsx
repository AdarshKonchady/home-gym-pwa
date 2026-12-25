import { useState } from 'react'
import { signIn } from '../store'

export function Login() {
  const [pw, setPw] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  return (
    <main className="screen" style={{ justifyContent: 'center' }}>
      <h1>Sign in</h1>
      <p className="muted" style={{ margin: 0 }}>This is a private site.</p>
      <form style={{ display: 'flex', flexDirection: 'column', gap: 12 }} onSubmit={async (e) => {
        e.preventDefault()
        if (!pw || busy) return
        setBusy(true); setErr(null)
        const r = await signIn(pw)
        setBusy(false)
        if (r) { setErr(r); setPw('') }
      }}>
        <input type="text" name="username" autoComplete="username" value="me" readOnly hidden />
        <label className="field">Password
          <input type="password" name="password" autoComplete="current-password" autoFocus value={pw} onChange={(e) => setPw(e.target.value)} aria-invalid={!!err} aria-describedby="login-error" />
        </label>
        <div id="login-error" role="alert" style={{ color: '#ffb4a8', minHeight: 22 }}>{err}</div>
        <button className="btn primary" disabled={!pw || busy}>{busy ? 'Checking…' : 'Sign in'}</button>
      </form>
    </main>
  )
}
