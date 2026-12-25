import { beforeEach, describe, expect, it } from 'vitest'
import { handle } from './handler.js'
import { GitHubStore, type Store } from './store.js'
import { bookAttempt, makeSession, readSession } from './auth.js'
import { challengeCookie, readChallenge } from './passkeys.js'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const PW = 'correct horse battery'
let env: Record<string, string>
const H = 'https://health.test'
const post = (route: string, body: unknown, h: Record<string, string> = {}) =>
  handle(route, new Request(`${H}/api/${route}`, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json', origin: H, host: 'health.test', 'x-forwarded-for': '1.1.1.1', ...h } }), env)
const get = (route: string, cookie = '') => handle(route, new Request(`${H}/api/${route}`, { headers: cookie ? { cookie } : {} }), env)
const read = async (r: Response) => (await r.json()) as any // eslint-disable-line
const signIn = async () => (await post('login', { password: PW })).headers.get('set-cookie')!.split(';')[0]

beforeEach(() => { env = { APP_PASSWORD: PW, DATA_DIR: mkdtempSync(join(tmpdir(), 'health-')) } })

describe('sign-in', () => {
  it('is off until everything is set, and refuses a short password', async () => {
    env = {}
    expect(await (await get('session')).json()).toEqual({ configured: false, signedIn: false })
    expect((await get('data')).status).toBe(503)
    env = { APP_PASSWORD: PW, DATA_DIR: '/tmp/x', VERCEL: '1' }
    expect(await (await get('session')).json()).toMatchObject({ configured: false })
    env = { APP_PASSWORD: 'short', DATA_DIR: '/tmp/x' }
    expect((await post('login', { password: 'short' })).status).toBe(503)
  })
  it('gives nothing away without a cookie, with a forged one, or after it expires', async () => {
    for (const r of ['data', 'gym']) for (const c of ['', '__Host-health=9999999999999.' + 'a'.repeat(43)]) expect((await get(r, c)).status).toBe(401)
    expect((await post('op', { type: 'tick', date: '2026-01-01', id: 'a', on: true })).status).toBe(401)
    const s = makeSession(PW, 'local', 'password', 1_700_000_000_000)
    expect(readSession(s, PW, 'local', 1_700_000_000_001)).toMatchObject({ by: 'password' })
    expect(readSession(s, PW, 'local', 1_800_000_000_000)).toBeNull()
    expect(readSession(s, 'another password', 'local', 1_700_000_000_001)).toBeNull()
    expect(readSession(s.replace('.password.', '.passwore.'), PW, 'local', 1_700_000_000_001)).toBeNull()
  })
  it('sets a locked-down cookie that opens the data', async () => {
    const r = await post('login', { password: PW })
    expect(r.headers.get('set-cookie')).toMatch(/HttpOnly; Secure; SameSite=Strict/)
    const c = r.headers.get('set-cookie')!.split(';')[0]
    expect((await get('data', c)).status).toBe(200)
    expect(await (await get('session', c)).json()).toEqual({ configured: true, signedIn: true })
  })
  it('locks an address after five wrong guesses, even with the right password', async () => {
    for (let i = 0; i < 5; i++) expect((await post('login', { password: 'nope' })).status).toBe(401)
    expect((await post('login', { password: PW })).status).toBe(429)
    expect((await post('login', { password: PW }, { 'x-forwarded-for': '2.2.2.2' })).status).toBe(200)
  })
  it('caps guesses from many addresses together and lets them back in later', async () => {
    const mem = new Map<string, string>()
    const store: Store = { read: async (p) => (mem.has(p) ? { text: mem.get(p)!, sha: 'x' } : null), write: async (p, t) => { mem.set(p, t); return true } }
    let ok = 0
    for (let i = 0; i < 30; i++) if (await bookAttempt(store, `10.0.0.${i}`, 's', 1000)) ok++
    expect(ok).toBe(20)
    expect(await bookAttempt(store, '10.0.0.1', 's', 1000 + 16 * 60000)).toBe(true)
    expect(mem.get('security/attempts.json')).not.toContain('10.0.0')
  })
  it('refuses changes sent from another site', async () => {
    const c = await signIn()
    const op = { type: 'tick', date: '2026-01-01', id: 'a', on: true }
    expect((await post('op', op, { cookie: c, origin: 'https://evil.test' })).status).toBe(403)
    expect((await post('op', op, { cookie: c, 'content-type': 'text/plain' })).status).toBe(403)
    expect((await post('op', op, { cookie: c })).status).toBe(200)
  })
})

describe('ending a sign-in and passkeys', () => {
  it('sign-out cancels that session on the server, and only that one', async () => {
    const a = await signIn(), b = await signIn()
    await post('logout', {}, { cookie: a })
    expect((await get('data', a)).status).toBe(401)
    expect((await get('data', b)).status).toBe(200)
  })
  it('signs out every other device but this one', async () => {
    const a = await signIn(), b = await signIn()
    await new Promise((r) => setTimeout(r, 5))
    const r = await post('passkey', { action: 'sign-out-others' }, { cookie: b })
    expect((await get('data', a)).status).toBe(401)
    expect((await get('data', b)).status).toBe(401)
    expect((await get('data', r.headers.get('set-cookie')!.split(';')[0])).status).toBe(200)
  })
  it('a session from a passkey ends when that passkey is not on the list', async () => {
    expect((await get('data', `__Host-health=${makeSession(PW, 'local', 'abcdefgh12345678')}`)).status).toBe(401)
  })
  it('needs a recent sign-in to add or remove one, and any sign-in to list them', async () => {
    expect((await get('passkey')).status).toBe(401)
    expect((await post('passkey', { action: 'add-options', name: 'x' })).status).toBe(401)
    const old = `__Host-health=${makeSession(PW, 'local', 'password', Date.now() - 11 * 60000)}`
    expect((await get('passkey', old)).status).toBe(200)
    for (const action of ['add-options', 'remove', 'sign-out-others']) {
      const r = await post('passkey', { action, name: 'x', ref: 'x' }, { cookie: old })
      expect([r.status, (await read(r)).confirm]).toEqual([403, true])
    }
  })
  it('gives every new passkey its own user id, so one phone can hold several', async () => {
    const c = await signIn()
    const one = await read(await post('passkey', { action: 'add-options', name: 'Phone' }, { cookie: c }))
    const two = await read(await post('passkey', { action: 'add-options', name: 'Phone 2' }, { cookie: c }))
    expect(one.user.id).not.toBe(two.user.id)
    expect(two.authenticatorSelection).toMatchObject({ residentKey: 'required', userVerification: 'required' })
  })
  it('only takes challenges it issued, for the same purpose, while they are fresh', async () => {
    const ch = 'c'.repeat(43), v = challengeCookie('add', ch, 's', 1_700_000_000_000)
    expect(readChallenge(v, 'add', 's', 1_700_000_000_001)).toBe(ch)
    expect(readChallenge(v, 'login', 's', 1_700_000_000_001)).toBeNull()
    expect(readChallenge(v, 'add', 'other', 1_700_000_000_001)).toBeNull()
    expect(readChallenge(v, 'add', 's', 1_700_000_400_000)).toBeNull()
    expect((await post('passkey', { action: 'login', response: { id: 'x' } })).status).toBe(400)
    const ask = (await post('passkey', { action: 'login-options' })).headers.get('set-cookie')!.split(';')[0]
    for (const response of [{ id: 'x' }, null, 'x']) expect((await post('passkey', { action: 'login', response }, { cookie: ask })).status).toBe(401)
  })
  it('refuses passkeys on the live site from any address but its own', async () => {
    env = { APP_PASSWORD: PW, DATA_REPO: 'a/b', GITHUB_DATA_TOKEN: 't' }
    expect((await post('passkey', { action: 'login-options' })).status).toBe(400)
    const S = 'https://health.adarshkonchady.com'
    const r = await handle('passkey', new Request(`${S}/api/passkey`, { method: 'POST', body: '{"action":"login-options"}', headers: { 'content-type': 'application/json', origin: S, host: 'health.adarshkonchady.com' } }), env)
    expect((await read(r)).rpId).toBe('health.adarshkonchady.com')
  })
})

describe('saving', () => {
  it('saves changes sent at the same time without losing any', async () => {
    const c = await signIn()
    for (let i = 0; i < 4; i++) expect((await post('op', { type: 'meal.add', date: '2026-01-02', meal: { id: `m${i}`, at: '08:00', name: 'Eggs', kcal: 140, protein: 12 } }, { cookie: c })).status).toBe(200)
    const d = await read(await handle('data', new Request(`${H}/api/data?months=2026-01,../x`, { headers: { cookie: c } }), env))
    expect(d.months['2026-01']['2026-01-02'].meals).toHaveLength(4)
    expect(Object.keys(d.months)).toEqual(['2026-01'])
  })
  it('rejects bad changes and says what is wrong', async () => {
    const c = await signIn()
    const bad = async (op: unknown) => { const r = await post('op', op, { cookie: c }); return [r.status, (await read(r)).error] }
    expect(await bad({ type: 'meal.add', date: '2026-02-30', meal: {} })).toEqual([400, 'Check the date'])
    expect(await bad({ type: 'weight', date: '2026-02-01', kg: 5 })).toEqual([400, 'Check the weight'])
    expect(await bad({ type: 'medical.save', list: '__proto__', item: { id: 'a' } })).toEqual([400, 'Check the list'])
    expect(await bad({ type: 'tick', date: '2026-02-01', id: '__proto__', on: true })).toEqual([400, 'Check the id'])
  })
  it('keeps two devices from overwriting each other’s workouts', async () => {
    const c = await signIn()
    const b = { sessions: [], sets: [] }
    expect((await post('gym', { sha: null, backup: b }, { cookie: c })).status).toBe(200)
    expect((await post('gym', { sha: null, backup: b }, { cookie: c })).status).toBe(409)
    const { sha } = await read(await get('gym', c))
    expect((await post('gym', { sha, backup: { ...b, sets: [1] } }, { cookie: c })).status).toBe(200)
  })
  it('reads files Claude wrote, and never leaks the error when the store fails', async () => {
    const c = await signIn()
    writeFileSync(join(env.DATA_DIR, 'reports.json'), JSON.stringify([{ id: 'r', date: '2026-01-04', title: 'Week', summary: 's', points: [], next: [] }]))
    expect((await read(await get('data', c))).reports).toHaveLength(1)
    writeFileSync(join(env.DATA_DIR, 'foods.json'), '{broken')
    const r = await get('data', c)
    expect(r.status).toBe(502)
    expect(JSON.stringify(await r.json())).not.toMatch(/broken|JSON/)
    expect(readFileSync(join(env.DATA_DIR, 'security/attempts.json'), 'utf8')).toBe('[]\n')
  })
  it('rejects a data repo name that could point somewhere else', () => { expect(() => new GitHubStore('a/b/../../c', 't')).toThrow() })
})
