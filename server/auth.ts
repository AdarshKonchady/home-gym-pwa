/** Password sign-in: signed, http-only cookies and a limit on wrong guesses that all servers share. */
import { createHmac, scryptSync, timingSafeEqual } from 'node:crypto'
import { update, type Store } from './store.js'

export const COOKIE = '__Host-health'
export const SESSION_DAYS = 30
export const MIN_PASSWORD = 12

const same = (a: Buffer, b: Buffer) => a.length === b.length && timingSafeEqual(a, b)
/** Slow on purpose, and tied to the data key, so a leaked cookie can't be used to guess the password. */
let cached: { from: string; key: Buffer } | null = null
function keyFor(password: string, salt: string): Buffer {
  const from = `${salt.length}:${salt}${password}`
  if (cached?.from !== from) cached = { from, key: scryptSync(password, salt, 32) }
  return cached.key
}

export function checkPassword(given: string, password: string, salt: string): boolean {
  return same(scryptSync(given, salt, 32), keyFor(password, salt))
}

const sign = (body: string, key: Buffer) => createHmac('sha256', key).update(body).digest('base64url')
/** Changing the password signs every device out, because the signing key comes from it. */
export function makeSession(password: string, salt: string, now = Date.now()): string {
  const exp = String(now + SESSION_DAYS * 86400000)
  return `${exp}.${sign(exp, keyFor(password, salt))}`
}
export function validSession(value: string | null, password: string, salt: string, now = Date.now()): boolean {
  const m = /^(\d{13})\.([\w-]{43})$/.exec(value ?? '')
  if (!m || Number(m[1]) < now) return false
  return same(Buffer.from(m[2]), Buffer.from(sign(m[1], keyFor(password, salt))))
}

export const cookie = (value: string, maxAge: number) => `${COOKIE}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Strict`
export function readCookie(header: string | null): string | null {
  for (const part of (header ?? '').split(';')) { const [k, ...v] = part.trim().split('='); if (k === COOKIE) return v.join('=') }
  return null
}

const WINDOW = 15 * 60000
export const PER_ADDRESS = 5
export const TOTAL = 20
interface Attempt { who: string; at: number }
const FILE = 'security/attempts.json'

/**
 * Book a guess before the password is checked, so many guesses sent at once can't slip past the limit.
 * Addresses are stored only as a keyed hash. False = too many guesses, try again later.
 */
export async function bookAttempt(store: Store, address: string, salt: string, now = Date.now()): Promise<boolean> {
  const who = createHmac('sha256', salt).update(address).digest('base64url').slice(0, 16)
  let ok = false
  await update<Attempt[]>(store, FILE, [], (cur) => {
    const recent = cur.filter((a) => now - a.at < WINDOW)
    ok = recent.length < TOTAL && recent.filter((a) => a.who === who).length < PER_ADDRESS
    return ok ? [...recent, { who, at: now }] : cur
  }, 'Sign-in attempt')
  return ok
}
/** A right password clears the slate. */
export const clearAttempts = (store: Store) => update<Attempt[]>(store, FILE, [], () => [], 'Signed in')
