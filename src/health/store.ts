/** Health data in the app: sign-in state, a copy on this device for offline use, and saving changes. */
import { useSyncExternalStore } from 'react'
import { startAuthentication, startRegistration } from '@simplewebauthn/browser'
import { db, exportAll, importAll } from '../db'
import { loadActive } from '../session'
import { demoDocs } from './demo'
import { isGymBackup, mergeGym, sameGym, stateMark, type GymBackup } from './gymMerge'
import { applyOp, emptyDocs, localDate, monthOf, type Docs, type Op } from './model'

/** `gym`: no sign-in is set up, so only the workout app shows. `demo`: sample data, nothing saved. */
export type Status = 'loading' | 'gym' | 'login' | 'ready' | 'demo'
export interface Health { status: Status; docs: Docs; /** Fresh data has arrived at least once (or a saved copy is showing). */ loaded: boolean; pending: number; problem: string | null }

const K = { on: 'health:on', cache: 'health:cache', outbox: 'health:outbox', gym: 'health:gym-base', passkey: 'health:passkey' }
const ls = {
  get: (k: string) => { try { return localStorage.getItem(k) } catch { return null } },
  set: (k: string, v: string | null) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v) } catch { /* full or blocked */ } },
}
const readJson = <T,>(k: string, or: T): T => { try { return (JSON.parse(ls.get(k) ?? 'null') as T | null) ?? or } catch { return or } }

let outbox: Op[] = readJson<Op[]>(K.outbox, [])
let state: Health = { status: 'loading', docs: emptyDocs(), loaded: false, pending: outbox.length, problem: null }
const subs = new Set<() => void>()
const set = (p: Partial<Health>) => { state = { ...state, ...p }; subs.forEach((f) => f()) }
export const useHealth = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f) } }, () => state, () => state)

const showCache = () => {
  const c = readJson<Docs | null>(K.cache, null)
  if (c) set({ docs: outbox.reduce(applyOp, { ...emptyDocs(), ...c }), loaded: true })
}
const post = (route: string, body: unknown) => fetch(`/api/${route}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
const errorOf = async (r: Response) => { try { return ((await r.json()) as { error?: string }).error ?? 'Something went wrong' } catch { return 'Something went wrong' } }
const signedOut = () => { set({ status: 'login' }) }

let booted = false
/** Find out whether this address needs a sign-in. The last answer is remembered, so it also opens offline. */
export async function boot() {
  if (booted) return
  booted = true
  const known = ls.get(K.on)
  if (known === 'in') { showCache(); set({ status: 'ready' }) } else if (known === 'off') set({ status: 'gym' })
  let s: { configured: boolean; signedIn: boolean } | null = null
  try {
    const r = await fetch('/api/session', { signal: AbortSignal.timeout(known ? 15000 : 5000) })
    if (r.ok && (r.headers.get('content-type') ?? '').includes('json')) s = await r.json()
    else if (r.ok) s = { configured: false, signedIn: false }
  } catch { /* offline */ }
  if (!s) { if (!known) set({ status: 'gym' }); if (known === 'out') set({ status: 'login' }); return }
  if (!s.configured) { ls.set(K.on, 'off'); if (state.status !== 'demo') set({ status: 'gym' }); return }
  if (!s.signedIn) { ls.set(K.on, 'out'); signedOut(); return }
  ls.set(K.on, 'in')
  set({ status: 'ready' })
  await refresh()
}

export function startDemo() { set({ status: 'demo', docs: demoDocs(), loaded: true, pending: 0, problem: null }) }

/** Sign in; returns what went wrong, or null. */
export async function signIn(password: string): Promise<string | null> {
  try {
    const r = await post('login', { password })
    if (!r.ok) return errorOf(r)
  } catch { return 'No connection. Try again.' }
  return opened()
}
function opened(): null {
  ls.set(K.on, 'in')
  if (state.status === 'ready') return null
  showCache()
  set({ status: 'ready', problem: null })
  void refresh()
  return null
}

// ---- passkeys
const SITE = 'health.adarshkonchady.com'
/** Passkeys belong to one address, so they are offered only there (and when testing on a computer). */
export const canPasskey = () => typeof window !== 'undefined' && !!window.PublicKeyCredential && (location.hostname === SITE || location.hostname === 'localhost')
export const usedPasskey = () => canPasskey() && ls.get(K.passkey) === '1'
const why = (e: unknown, stopped: string) => {
  const n = e instanceof Error ? e.name : ''
  return n === 'NotAllowedError' || n === 'AbortError' ? stopped : e instanceof TypeError ? 'No connection. Try again.' : 'This device could not use a passkey.'
}
const ask = async <T,>(b: Record<string, unknown>): Promise<T> => {
  const r = await post('passkey', b)
  const j = (await r.json().catch(() => ({}))) as T & { error?: string; confirm?: boolean }
  if (!r.ok) throw new Refused(j.error ?? 'Something went wrong', !!j.confirm)
  return j
}
class Refused extends Error { readonly confirm: boolean; constructor(m: string, confirm: boolean) { super(m); this.confirm = confirm } }
export async function signInPasskey(): Promise<string | null> {
  try {
    const optionsJSON = await ask<Parameters<typeof startAuthentication>[0]['optionsJSON']>({ action: 'login-options' })
    await ask({ action: 'login', response: await startAuthentication({ optionsJSON }) })
  } catch (e) { return e instanceof Refused ? e.message : why(e, 'No passkey was used. Try again, or use your password.') }
  ls.set(K.passkey, '1')
  return opened()
}
export interface PasskeyRow { ref: string; name: string; createdAt: number; lastUsed: number | null; current: boolean }
export async function passkeys(): Promise<PasskeyRow[] | null> {
  try { const r = await fetch('/api/passkey'); return r.ok ? ((await r.json()) as { keys: PasskeyRow[] }).keys : null } catch { return null }
}
/** `confirm` means: sign in again first, then repeat. */
export type Outcome = { ok: true } | { ok: false; error: string; confirm: boolean }
const outcome = async (f: () => Promise<unknown>): Promise<Outcome> => {
  try { await f(); return { ok: true } } catch (e) { return { ok: false, confirm: e instanceof Refused && e.confirm, error: e instanceof Refused ? e.message : why(e, 'No passkey was added.') } }
}
export const addPasskey = (name: string) => outcome(async () => {
  const optionsJSON = await ask<Parameters<typeof startRegistration>[0]['optionsJSON']>({ action: 'add-options', name })
  await ask({ action: 'add', name, response: await startRegistration({ optionsJSON }) })
  ls.set(K.passkey, '1')
})
export const removePasskey = (ref: string) => outcome(() => ask({ action: 'remove', ref }))
export const signOutOthers = () => outcome(() => ask({ action: 'sign-out-others' }))
/** Sign out and remove the health data from this device. False when changes are still waiting to be saved. */
export async function signOut(): Promise<string | null> {
  await flush()
  if (outbox.length) return 'Some changes are not saved yet. Connect to the internet first.'
  try { const r = await post('logout', {}); if (!r.ok) return errorOf(r) } catch { return 'No connection. You need to be online to sign out.' }
  ls.set(K.cache, null); ls.set(K.outbox, null); ls.set(K.on, 'out')
  set({ status: 'login', docs: emptyDocs(), loaded: false, pending: 0, problem: null })
  return null
}

const prevMonth = (m: string) => { const [y, n] = m.split('-').map(Number); return n === 1 ? `${y - 1}-12` : `${y}-${String(n - 1).padStart(2, '0')}` }
const wanted = new Set<string>()
/** Load a month that isn't here yet (when looking back). */
export function needMonth(date: string) {
  const m = monthOf(date)
  if (state.status !== 'ready' || state.docs.months[m] || wanted.has(m)) return
  wanted.add(m)
  void refresh()
}

/** Changes saved since the current load began; the reply may have been read before them. */
let sent: Op[] = []
let loading: Promise<void> | null = null
export function refresh(): Promise<void> {
  if (state.status !== 'ready') return Promise.resolve()
  loading ??= load().finally(() => { loading = null })
  return loading
}
async function load() {
  await flush()
  sent = []
  const now = monthOf(localDate())
  const months = [now, prevMonth(now), ...[...wanted].filter((m) => m !== now && m !== prevMonth(now)).slice(-4)]
  try {
    const r = await fetch(`/api/data?months=${months.join()}`)
    if (r.status === 401) { ls.set(K.on, 'out'); signedOut(); return }
    if (!r.ok) { set({ problem: await errorOf(r) }); return }
    const fresh = (await r.json()) as Docs
    ls.set(K.cache, JSON.stringify(fresh))
    // changes made while this was loading go on top
    set({ docs: [...sent, ...outbox].reduce(applyOp, { ...fresh, months: { ...state.docs.months, ...fresh.months } }), loaded: true, problem: null })
    void syncGym()
  } catch { set({ problem: state.loaded ? 'Offline. Showing the last copy.' : 'No connection.' }) }
}

/** Make a change: it shows at once and is saved in the background, or later if there's no connection. */
export function change(op: Op) {
  set({ docs: applyOp(state.docs, op) })
  if (state.status !== 'ready') return
  outbox = [...outbox, op]
  ls.set(K.outbox, JSON.stringify(outbox))
  set({ pending: outbox.length })
  void flush()
}

let flushing: Promise<void> | null = null
function flush(): Promise<void> {
  flushing ??= send().finally(() => { flushing = null })
  return flushing
}
async function send() {
  while (outbox.length && state.status === 'ready') {
    const op = outbox[0]
    let r: Response
    try { r = await post('op', op) } catch { set({ problem: 'Offline. Changes will be saved when you reconnect.' }); return }
    if (r.status === 401) { ls.set(K.on, 'out'); signedOut(); return }
    if (!r.ok && r.status !== 400) { set({ problem: await errorOf(r) }); return }
    // a change the server will never accept is dropped, and the saved version comes back on refresh
    const rejected = r.status === 400 ? await errorOf(r) : null
    outbox = outbox.slice(1)
    if (!rejected) sent.push(op)
    ls.set(K.outbox, outbox.length ? JSON.stringify(outbox) : null)
    set({ pending: outbox.length, problem: rejected ? `Not saved: ${rejected}` : null })
    // keep the offline copy current
    if (!outbox.length) ls.set(K.cache, JSON.stringify(state.docs))
  }
}

// ---- workouts: kept on the device as before, with a copy on the server shared between devices
let gymSync: Promise<void> | null = null
export function syncGym(): Promise<void> {
  if (state.status !== 'ready') return Promise.resolve()
  gymSync ??= doGym().catch((e) => { console.warn('workout sync', e) }).finally(() => { gymSync = null })
  return gymSync
}
async function doGym() {
  for (let i = 0; i < 3; i++) {
    // never swap the database underneath a workout in progress
    if (loadActive()) return
    const r = await fetch('/api/gym')
    if (!r.ok) return
    const { sha, backup } = (await r.json()) as { sha: string | null; backup: unknown }
    const local = JSON.parse(await exportAll()) as GymBackup
    const remote = isGymBackup(backup) ? backup : null
    const merged = remote ? mergeGym(local, remote, ls.get(K.gym)) : local
    if (loadActive()) return
    if (!sameGym(merged, local)) await importAll(JSON.stringify(merged))
    const same = remote && sameGym(merged, remote)
    const empty = !merged.sessions.some((s) => s.endedAt) && !merged.kv.length
    if (!same && !empty) {
      const p = await post('gym', { sha, backup: { ...merged, sessions: merged.sessions.filter((s) => s.endedAt) } })
      if (p.status === 409) continue
      if (!p.ok) return
    }
    ls.set(K.gym, stateMark(merged))
    return
  }
}

if (typeof window !== 'undefined') {
  const wake = () => { if (document.visibilityState === 'visible') void refresh() }
  document.addEventListener('visibilitychange', wake)
  window.addEventListener('online', wake)
}
/** Finished workouts, for the dashboard. */
export const finishedSince = async (ms: number) => db.sessions.where('startedAt').aboveOrEqual(ms).filter((x) => !!x.endedAt && x.dayId !== 'care-foosball').toArray()
