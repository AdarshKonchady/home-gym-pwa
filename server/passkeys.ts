/** Passkeys, and the list of sign-ins that were cancelled early. Only public keys are stored here. */
import { createHash, createHmac } from 'node:crypto'
import { generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse, type AuthenticationResponseJSON, type RegistrationResponseJSON } from '@simplewebauthn/server'
import { sameText, type Session } from './auth.js'
import { update, type Store } from './store.js'

/** Passkeys belong to one address. Asking for them on any other address never works. */
export const SITE = 'https://health.adarshkonchady.com'
export const CHALLENGE_COOKIE = '__Host-health-ask'
export const CHALLENGE_SECONDS = 300
export const MAX_KEYS = 20

export interface Passkey { id: string; publicKey: string; counter: number; transports?: string[]; name: string; createdAt: number; lastUsed?: number }
export interface Security { keys: Passkey[]; /** Sign-ins older than this are cancelled. */ since: number; /** Sign-ins ended with "Sign out". */ ended: { id: string; exp: number }[]; /** Challenges already used, so none works twice. */ used: { c: string; exp: number }[] }
const FILE = 'security/passkeys.json'
const EMPTY: Security = { keys: [], since: 0, ended: [], used: [] }

const change = (store: Store, f: (s: Security) => Security, message: string) =>
  update<Security>(store, FILE, EMPTY, (s) => { const now = Date.now(); return f({ ...EMPTY, ...s, ended: (s.ended ?? []).filter((x) => x.exp > now), used: (s.used ?? []).filter((x) => x.exp > now) }) }, message)
export async function readSecurity(store: Store): Promise<Security> {
  const f = await store.read(FILE)
  return f ? { ...EMPTY, ...(JSON.parse(f.text) as Security) } : EMPTY
}

/** Short stand-in for a passkey inside a session. */
export const keyRef = (id: string) => createHash('sha256').update(id).digest('base64url').slice(0, 16)
/** A session ends early when it was signed out, everything was signed out, or its passkey was removed. */
export const stillGood = (x: Session, s: Security) =>
  x.at >= s.since && !s.ended.some((e) => e.id === x.id) && (x.by === 'password' || s.keys.some((k) => keyRef(k.id) === x.by))
export const endSession = (store: Store, x: Session) => change(store, (s) => ({ ...s, ended: [...s.ended, { id: x.id, exp: x.exp }] }), 'Signed out')
export const endAll = (store: Store, now: number) => change(store, (s) => ({ ...s, since: now, ended: [] }), 'Signed out everywhere')

// ---- challenges: signed, short-lived, and tied to what they were issued for
type Kind = 'login' | 'add'
const sign = (t: string, salt: string) => createHmac('sha256', salt).update(`challenge:${t}`).digest('base64url')
export function challengeCookie(kind: Kind, challenge: string, salt: string, now = Date.now()) {
  const t = `${kind}.${now + CHALLENGE_SECONDS * 1000}.${challenge}`
  return `${t}.${sign(t, salt)}`
}
export function readChallenge(value: string | null, kind: Kind, salt: string, now = Date.now()): string | null {
  const m = /^((login|add)\.(\d{13})\.([\w-]{20,100}))\.([\w-]{43})$/.exec(value ?? '')
  return m && m[2] === kind && Number(m[3]) > now && sameText(m[5], sign(m[1], salt)) ? m[4] : null
}

const rpID = (site: string) => new URL(site).hostname
export const loginOptions = (site: string) => generateAuthenticationOptions({ rpID: rpID(site), userVerification: 'required', timeout: CHALLENGE_SECONDS * 1000 })
/** Each passkey gets its own random user id (the default), so one phone can hold several side by side. */
export const addOptions = (site: string, name: string) => generateRegistrationOptions({
  rpName: 'Health', rpID: rpID(site), userName: name, userDisplayName: name, attestationType: 'none', timeout: CHALLENGE_SECONDS * 1000,
  authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
})

/** The passkey that signed this challenge, or null. */
export async function login(store: Store, site: string, challenge: string, response: AuthenticationResponseJSON): Promise<Passkey | null> {
  const key = (await readSecurity(store)).keys.find((k) => k.id === response?.id)
  if (!key) return null
  let counter: number
  try {
    const v = await verifyAuthenticationResponse({
      response, expectedChallenge: challenge, expectedOrigin: site, expectedRPID: rpID(site), requireUserVerification: true,
      credential: { id: key.id, publicKey: new Uint8Array(Buffer.from(key.publicKey, 'base64url')), counter: key.counter },
    })
    if (!v.verified) return null
    counter = v.authenticationInfo.newCounter
  } catch { return null }
  const c = createHash('sha256').update(challenge).digest('base64url').slice(0, 22)
  let ok = false
  await change(store, (s) => {
    ok = !s.used.some((u) => u.c === c) && s.keys.some((k) => k.id === key.id)
    return ok ? { ...s, used: [...s.used, { c, exp: Date.now() + CHALLENGE_SECONDS * 1000 }], keys: s.keys.map((k) => (k.id === key.id ? { ...k, counter, lastUsed: Date.now() } : k)) } : s
  }, 'Passkey sign-in')
  return ok ? key : null
}

export async function add(store: Store, site: string, challenge: string, response: RegistrationResponseJSON, name: string): Promise<string | null> {
  let k: Passkey
  try {
    const v = await verifyRegistrationResponse({ response, expectedChallenge: challenge, expectedOrigin: site, expectedRPID: rpID(site), requireUserVerification: true })
    if (!v.verified) return 'That passkey could not be checked. Try again.'
    const c = v.registrationInfo.credential
    k = { id: c.id, publicKey: Buffer.from(c.publicKey).toString('base64url'), counter: c.counter, name, createdAt: Date.now() }
  } catch { return 'That passkey could not be checked. Try again.' }
  let error: string | null = null
  await change(store, (s) => {
    error = s.keys.some((x) => x.id === k.id) ? 'That passkey is already here.' : s.keys.length >= MAX_KEYS ? `You can have up to ${MAX_KEYS} passkeys.` : null
    return error ? s : { ...s, keys: [...s.keys, k] }
  }, 'Passkey added')
  return error
}
export const remove = (store: Store, ref: string) => change(store, (s) => ({ ...s, keys: s.keys.filter((k) => keyRef(k.id) !== ref) }), 'Passkey removed')
