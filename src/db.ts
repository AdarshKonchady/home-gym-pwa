import Dexie, { type EntityTable } from 'dexie'
import { DEFAULT_SETTINGS, migrateSettings } from './domain/defaults'
import { CALIBRATION_SESSIONS } from './domain/calibrate'
import { pbMicroOf } from './domain/equipment'
import { EXERCISES } from './domain/exercises'
import type { ProgressState, SessionPlan, SetLog, Settings, Slot } from './domain/types'

export interface SessionRow {
  id?: number
  dayId: string
  startedAt: number
  endedAt?: number
  plan: SessionPlan
  /** Exercises skipped during the workout. */
  skipped?: string[]
}

export interface CarryRow {
  id?: number
  group: 'upper' | 'lower'
  slot: Slot
  createdAt: number
}

export interface KV {
  key: string
  value: unknown
}

export const db = new Dexie('home-gym') as Dexie & {
  sessions: EntityTable<SessionRow, 'id'>
  sets: EntityTable<SetLog, 'id'>
  progress: EntityTable<ProgressState, 'exerciseId'>
  carry: EntityTable<CarryRow, 'id'>
  kv: EntityTable<KV, 'key'>
}

db.version(1).stores({
  sessions: '++id, dayId, startedAt',
  sets: '++id, sessionId, exerciseId, at',
  progress: 'exerciseId',
  carry: '++id, group',
  kv: 'key',
})

// v2: lighter PowerBlock starting weights. A lift still finding its weight (fewer than two sessions)
// drops to the new start if its old guess was heavier.
db.version(2).stores({
  sessions: '++id, dayId, startedAt',
  sets: '++id, sessionId, exerciseId, at',
  progress: 'exerciseId',
  carry: '++id, group',
  kv: 'key',
}).upgrade(async (tx) => {
  await tx.table('progress').toCollection().modify((p: ProgressState) => {
    const ex = EXERCISES[p.exerciseId]
    if (ex?.load === 'powerblock' && (p.sessions ?? 0) < CALIBRATION_SESSIONS && p.load > ex.startLoad) p.load = ex.startLoad
  })
})

// keep the micro weights that are in the PowerBlock handles: read them from the last PowerBlock set logged
db.version(3).stores({
  sessions: '++id, dayId, startedAt',
  sets: '++id, sessionId, exerciseId, at',
  progress: 'exerciseId',
  carry: '++id, group',
  kv: 'key',
}).upgrade(async (tx) => {
  const row = await tx.table('kv').get('settings')
  const saved = row?.value as Partial<Settings> | undefined
  if (!saved || saved.pbMicroPicked) return
  const last = await tx.table('sets').orderBy('at').reverse()
    .filter((l: SetLog) => l.load > 0 && EXERCISES[l.exerciseId]?.load === 'powerblock').first() as SetLog | undefined
  if (last) await tx.table('kv').put({ key: 'settings', value: { ...saved, pbMicro: pbMicroOf(last.load) } })
})

export { DEFAULT_SETTINGS, migrateSettings }

export async function loadSettings(): Promise<Settings> {
  const row = await db.kv.get('settings')
  return migrateSettings((row?.value as Partial<Settings>) ?? {})
}

export async function saveSettings(s: Settings) {
  await db.kv.put({ key: 'settings', value: s })
}

/** Merge a change into the stored settings (safe when several changes land quickly). */
export async function patchSettings(patch: Partial<Settings>) {
  await db.transaction('rw', db.kv, async () => {
    const cur = await loadSettings()
    await db.kv.put({ key: 'settings', value: { ...cur, ...patch } })
  })
}

/** Ask the browser not to evict our data under storage pressure. */
export async function requestPersistence(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false
    if (await navigator.storage.persisted()) return true
    return await navigator.storage.persist()
  } catch {
    return false
  }
}

export async function isPersisted(): Promise<boolean> {
  try { return (await navigator.storage?.persisted?.()) ?? false } catch { return false }
}

export async function markBackedUp() {
  await db.kv.put({ key: 'lastBackupAt', value: Date.now() })
}

/**
 * Save a backup file: share sheet on phones (pick Google Drive, Files or iCloud), download elsewhere.
 * Returns how it was saved, or null if the user cancelled.
 */
export async function saveBackup(): Promise<'shared' | 'downloaded' | null> {
  const json = await exportAll()
  const name = `home-gym-backup-${new Date().toISOString().slice(0, 10)}.json`
  const file = new File([json], name, { type: 'application/json' })
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: 'Home Gym backup' })
      await markBackedUp()
      return 'shared'
    }
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') return null
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  await markBackedUp()
  return 'downloaded'
}

/** Everything as JSON, for a manual backup. */
export async function exportAll(): Promise<string> {
  const [sessions, sets, progress, carry, kv] = await Promise.all([
    db.sessions.toArray(), db.sets.toArray(), db.progress.toArray(), db.carry.toArray(), db.kv.toArray(),
  ])
  return JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), sessions, sets, progress, carry, kv }, null, 2)
}

export async function importAll(json: string) {
  const data = JSON.parse(json)
  await db.transaction('rw', [db.sessions, db.sets, db.progress, db.carry, db.kv], async () => {
    await Promise.all([db.sessions.clear(), db.sets.clear(), db.progress.clear(), db.carry.clear(), db.kv.clear()])
    await db.sessions.bulkAdd(data.sessions ?? [])
    await db.sets.bulkAdd(data.sets ?? [])
    await db.progress.bulkAdd(data.progress ?? [])
    await db.carry.bulkAdd(data.carry ?? [])
    await db.kv.bulkAdd(data.kv ?? [])
  })
}
