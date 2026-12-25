/** The whole server: sign-in, reading the health data, saving a change, and the workout backup. */
import { applyOp, BadOp, checkOp, emptyDocs, emptyMedical, EMPTY_PROFILE, fileOf, type Docs } from '../src/health/model.js'
import { bookAttempt, checkPassword, clearAttempts, cookie, makeSession, MIN_PASSWORD, readCookie, SESSION_DAYS, validSession } from './auth.js'
import { FileStore, GitHubStore, update, type Store } from './store.js'

interface Config { password: string; salt: string; store: Store }
export type Env = Record<string, string | undefined>

/** Null until the password, data repo and access key are all set; then the app needs a sign-in. */
export function config(env: Env): Config | null {
  const password = env.APP_PASSWORD ?? ''
  // a folder on this computer is only for local testing
  if (env.DATA_DIR && !env.VERCEL) return password ? { password, salt: 'local', store: new FileStore(env.DATA_DIR) } : null
  if (!password || !env.GITHUB_DATA_TOKEN || !env.DATA_REPO) return null
  return { password, salt: env.GITHUB_DATA_TOKEN, store: new GitHubStore(env.DATA_REPO.trim(), env.GITHUB_DATA_TOKEN.trim()) }
}

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', ...headers } })
const fail = (status: number, error: string) => json({ error }, status)

const MAX_BODY = 4_000_000
async function body(req: Request, max = 20_000): Promise<unknown> {
  const t = await req.text()
  if (t.length > max) throw new BadOp('too large')
  try { return JSON.parse(t) } catch { throw new BadOp('json') }
}

/** Changes must come from the app itself: same address, sent as JSON. */
function fromApp(req: Request): boolean {
  const origin = req.headers.get('origin')
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? new URL(req.url).host
  let from = ''
  try { from = new URL(origin ?? '').host } catch { return false }
  return from === host && (req.headers.get('content-type') ?? '').startsWith('application/json')
}

const parse = <T>(f: { text: string } | null, empty: T): T => (f ? { ...empty, ...(JSON.parse(f.text) as T) } : empty)
const parseList = <T>(f: { text: string } | null): T[] => { const x: unknown = f ? JSON.parse(f.text) : []; return Array.isArray(x) ? x : [] }

export async function handle(route: string, req: Request, env: Env = process.env): Promise<Response> {
  try {
    const c = config(env)
    if (route === 'session') {
      if (!c) return json({ configured: false, signedIn: false })
      return json({ configured: true, signedIn: c.password.length >= MIN_PASSWORD && validSession(readCookie(req.headers.get('cookie')), c.password, c.salt) })
    }
    if (!c) return fail(503, 'Not set up yet')
    if (c.password.length < MIN_PASSWORD) return fail(503, `The password must be at least ${MIN_PASSWORD} characters. Change APP_PASSWORD in Vercel.`)
    if (req.method !== 'GET' && !fromApp(req)) return fail(403, 'Not allowed')

    if (route === 'login') {
      if (req.method !== 'POST') return fail(405, 'Not allowed')
      const given = (await body(req, 1000)) as { password?: unknown } | null
      if (typeof given?.password !== 'string' || given.password.length > 200) return fail(400, 'Enter your password')
      const address = (req.headers.get('x-forwarded-for') ?? 'unknown').split(',')[0].trim()
      if (!(await bookAttempt(c.store, address, c.salt))) return fail(429, 'Too many tries. Wait 15 minutes and try again.')
      if (!checkPassword(given.password, c.password, c.salt)) return fail(401, 'That password is not right.')
      await clearAttempts(c.store)
      return json({ ok: true }, 200, { 'set-cookie': cookie(makeSession(c.password, c.salt), SESSION_DAYS * 86400) })
    }
    if (route === 'logout') return req.method === 'POST' ? json({ ok: true }, 200, { 'set-cookie': cookie('', 0) }) : fail(405, 'Not allowed')

    // ---- everything below needs a sign-in
    if (!validSession(readCookie(req.headers.get('cookie')), c.password, c.salt)) return fail(401, 'Signed out')

    if (route === 'data' && req.method === 'GET') {
      const months = (new URL(req.url).searchParams.get('months') ?? '').split(',').filter((m) => /^\d{4}-(0[1-9]|1[0-2])$/.test(m)).slice(0, 6)
      const [profile, foods, medical, reports, ...days] = await Promise.all(['profile.json', 'foods.json', 'medical.json', 'reports.json', ...months.map((m) => `days/${m}.json`)].map((p) => c.store.read(p)))
      const docs: Docs = { profile: parse(profile, EMPTY_PROFILE), foods: parseList(foods), medical: parse(medical, emptyMedical()), reports: parseList(reports), months: Object.fromEntries(months.map((m, i) => [m, parse(days[i], {})])) }
      return json(docs)
    }
    if (route === 'op' && req.method === 'POST') {
      const op = checkOp(await body(req))
      const f = fileOf(op)
      const read = (d: Docs) => (f.month ? d.months[f.month] : d[f.key])
      const wrap = (cur: unknown): Docs => (f.month ? { ...emptyDocs(), months: { [f.month]: cur as Docs['months'][string] } } : { ...emptyDocs(), [f.key]: cur })
      const empty = f.month ? {} : emptyDocs()[f.key]
      await update<unknown>(c.store, f.path, empty, (cur) => read(applyOp(wrap(cur), op)), `Update ${f.path}`)
      return json({ ok: true })
    }
    if (route === 'gym') {
      const cur = await c.store.read('gym.json')
      if (req.method === 'GET') return json({ sha: cur?.sha ?? null, backup: cur ? JSON.parse(cur.text) : null })
      if (req.method === 'POST') {
        const b = (await body(req, MAX_BODY)) as { sha?: unknown; backup?: Record<string, unknown> } | null
        if (!b?.backup || !Array.isArray(b.backup.sessions) || !Array.isArray(b.backup.sets) || !(b.sha === null || typeof b.sha === 'string')) return fail(400, 'Not a workout backup')
        if ((cur?.sha ?? null) !== b.sha) return fail(409, 'Changed on another device')
        const ok = await c.store.write('gym.json', `${JSON.stringify(b.backup)}\n`, b.sha, 'Update gym.json')
        return ok ? json({ ok: true }) : fail(409, 'Changed on another device')
      }
    }
    return fail(404, 'Not found')
  } catch (e) {
    if (e instanceof BadOp) return fail(400, `Check the ${e.message}`)
    console.error('health api', route, e instanceof Error ? e.message : 'error')
    return fail(502, 'Could not reach the data store. Try again.')
  }
}
