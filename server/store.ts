/**
 * Where the health data is kept: JSON files in a private GitHub repo that holds nothing else, so the
 * access key can't reach anything but this data, and Claude can read and add to it through git.
 */
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

export interface Store {
  read(path: string): Promise<{ text: string; sha: string } | null>
  /** Save when the file is still at `sha` (null = it must not exist yet). False when someone else changed it first. */
  write(path: string, text: string, sha: string | null, message: string): Promise<boolean>
}

export class GitHubStore implements Store {
  private readonly repo: string
  private readonly token: string
  constructor(repo: string, token: string) {
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error('DATA_REPO must look like owner/name')
    this.repo = repo
    this.token = token
  }
  private call(path: string, init: RequestInit = {}, accept = 'application/vnd.github+json') {
    return fetch(`https://api.github.com/repos/${this.repo}/${path}`, {
      ...init, cache: 'no-store', signal: AbortSignal.timeout(9000),
      headers: { accept, authorization: `Bearer ${this.token}`, 'x-github-api-version': '2022-11-28', 'user-agent': 'health-dashboard', ...(init.body ? { 'content-type': 'application/json' } : {}) },
    })
  }
  async read(path: string) {
    const r = await this.call(`contents/${path}`)
    if (r.status === 404) return null
    if (!r.ok) throw new Error(`GitHub read ${r.status}`)
    const f = (await r.json()) as { sha: string; content?: string; encoding?: string }
    if (f.encoding === 'base64' && f.content != null) return { sha: f.sha, text: Buffer.from(f.content, 'base64').toString('utf8') }
    // files over 1 MB come without their content
    const b = await this.call(`git/blobs/${f.sha}`, {}, 'application/vnd.github.raw+json')
    if (!b.ok) throw new Error(`GitHub blob ${b.status}`)
    return { sha: f.sha, text: await b.text() }
  }
  async write(path: string, text: string, sha: string | null, message: string) {
    const r = await this.call(`contents/${path}`, { method: 'PUT', body: JSON.stringify({ message, content: Buffer.from(text, 'utf8').toString('base64'), ...(sha ? { sha } : {}) }) })
    if (r.ok) return true
    if (r.status === 409 || r.status === 422) return false
    throw new Error(`GitHub write ${r.status}`)
  }
}

/** Files in a folder, for running the app on a computer (`npm run dev:full`). Never used on Vercel. */
export class FileStore implements Store {
  private readonly dir: string
  constructor(dir: string) { this.dir = dir }
  private sha = (t: string) => createHash('sha1').update(t).digest('hex')
  async read(path: string) {
    try { const text = await readFile(join(this.dir, path), 'utf8'); return { text, sha: this.sha(text) } } catch { return null }
  }
  async write(path: string, text: string, sha: string | null) {
    if (((await this.read(path))?.sha ?? null) !== sha) return false
    await mkdir(dirname(join(this.dir, path)), { recursive: true })
    await writeFile(join(this.dir, path), text)
    return true
  }
}

/** Read, change and save a JSON file, starting over if it changed in between. */
export async function update<T>(store: Store, path: string, empty: T, change: (cur: T) => T, message: string): Promise<T> {
  for (let i = 0; i < 5; i++) {
    const f = await store.read(path)
    const cur = f ? (JSON.parse(f.text) as T) : empty
    const next = change(cur)
    const text = `${JSON.stringify(next, null, 1)}\n`
    if (f && f.text === text) return next
    if (await store.write(path, text, f?.sha ?? null, message)) return next
    await new Promise((r) => setTimeout(r, 60 * (i + 1) + Math.random() * 120))
  }
  throw new Error('busy')
}
