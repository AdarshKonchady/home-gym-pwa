/** Joining the workout data on this device with the copy on the server. Pure, so it can be tested. */
interface Row { id?: number; startedAt?: number; endedAt?: number; sessionId?: number; exerciseId?: string; setIndex?: number; at?: number }
export interface GymBackup { version?: number; exportedAt?: string; sessions: Row[]; sets: Row[]; progress: unknown[]; carry: unknown[]; kv: { key: string; value: unknown }[] }

export const isGymBackup = (x: unknown): x is GymBackup => {
  const b = x as GymBackup | null
  return !!b && Array.isArray(b.sessions) && Array.isArray(b.sets) && Array.isArray(b.progress) && Array.isArray(b.carry) && Array.isArray(b.kv)
}

const sorted = (x: unknown): unknown => Array.isArray(x) ? x.map(sorted) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, sorted(v)])) : x
/** A short fingerprint of the weights, carried work and settings (everything but the workout history). */
export function stateMark(b: GymBackup): string {
  const by = <T>(xs: T[], k: (x: T) => string) => [...xs].sort((p, q) => k(p).localeCompare(k(q)))
  const t = JSON.stringify(sorted([by(b.progress as { exerciseId: string }[], (x) => x.exerciseId), (b.carry as { id?: number }[]).map(({ id: _id, ...x }) => x), by(b.kv, (x) => x.key)]))
  let h = 5381
  for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0
  return `${t.length}-${h.toString(36)}`
}
const lastDone = (b: GymBackup) => Math.max(0, ...b.sessions.map((s) => s.endedAt ?? 0))
const isNew = (b: GymBackup) => !b.sessions.some((s) => s.endedAt) && !b.progress.length && !b.kv.some((x) => x.key === 'settings' && (x.value as { setupDone?: boolean })?.setupDone)

/**
 * Every finished workout from both sides is kept. Weights and settings come from the side that changed
 * since the last sync (`base`); if both did, from the one with the newer workout.
 */
export function mergeGym(local: GymBackup, remote: GymBackup, base: string | null): GymBackup {
  const sessions: Row[] = [], sets: Row[] = [], seen = new Set<number>()
  for (const side of [local, remote]) for (const s of side.sessions) {
    if (!s.endedAt || s.startedAt == null || seen.has(s.startedAt)) continue
    seen.add(s.startedAt)
    sessions.push({ ...s, id: -1 })
    sets.push(...side.sets.filter((x) => x.sessionId === s.id).map((x) => ({ ...x, sessionId: s.startedAt })))
  }
  sessions.sort((a, b) => a.startedAt! - b.startedAt!)
  const idFor = new Map(sessions.map((s, i) => [s.startedAt!, i + 1]))
  sessions.forEach((s, i) => { s.id = i + 1 })
  const l = stateMark(local), r = stateMark(remote)
  const from = isNew(local) ? remote : isNew(remote) ? local : l === r || r === base ? local : l === base ? remote : lastDone(remote) > lastDone(local) ? remote : local
  return { version: 1, sessions, progress: from.progress, carry: from.carry, kv: from.kv,
    sets: sets.map((x) => ({ ...x, sessionId: idFor.get(x.sessionId!)! })).sort((a, b) => (a.at ?? 0) - (b.at ?? 0)).map((x, i) => ({ ...x, id: i + 1 })) }
}

/** Same workouts and same state (ids and export time don't matter). */
export function sameGym(a: GymBackup, b: GymBackup): boolean {
  const done = (x: GymBackup) => x.sessions.filter((s) => s.endedAt).map((s) => s.startedAt!).sort((p, q) => p - q).join()
  return done(a) === done(b) && a.sets.length === b.sets.length && stateMark(a) === stateMark(b)
}
