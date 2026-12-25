import { beforeEach, describe, expect, it } from 'vitest'
import { handle } from './handler.js'
import { GitHubStore, type Store } from './store.js'
import { bookAttempt, makeSession, validSession } from './auth.js'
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
    const s = makeSession(PW, 'local', 1_700_000_000_000)
    expect(validSession(s, PW, 'local', 1_700_000_000_001)).toBe(true)
    expect(validSession(s, PW, 'local', 1_800_000_000_000)).toBe(false)
    expect(validSession(s, 'another password', 'local', 1_700_000_000_001)).toBe(false)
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
