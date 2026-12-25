/**
 * Where the user trains. Home is the settings themselves; every other place (an apartment or hotel gym)
 * lists only what it has. `atPlace` gives the settings as they apply where the user is now, so the
 * planner, the weights and the swaps need no special cases. Screens that edit the home gym keep
 * using the saved settings.
 */
import type { Place, Settings } from './types'

export const HOME = 'home'

/** Ready-made first place: a rack of dumbbells, a flat bench and a treadmill. */
export const APARTMENT: Place = {
  id: 'apartment', name: 'Apartment gym',
  dumbbells: { min: 5, max: 50, step: 5, hidden: [] },
  gear: { bench: true, treadmill: true },
}

/** Stations a place can have. */
export const PLACE_GEAR: { id: string; name: string; detail: string }[] = [
  { id: 'bench', name: 'Bench', detail: 'Flat is enough for presses, one-arm rows and step-ups' },
  { id: 'incline', name: 'Its back tilts up', detail: 'Adds incline press, incline curl and chest-supported row' },
  { id: 'tower', name: 'Pull-up bar and dip station', detail: 'Pull-ups, chin-ups, dips, knee raises' },
  { id: 'treadmill', name: 'Treadmill', detail: 'Warm-up walks and easy rest-day walks' },
]

const KNOWN = ['bench', 'incline', 'leg', 'tower', 'stands', 'treadmill', 'bar', 'ez']

/** Every weight on a place's rack, hidden ones included. */
export function rackAll(d: NonNullable<Place['dumbbells']>): number[] {
  const out: number[] = []
  for (let v = d.min; v <= d.max + 1e-9 && out.length < 60; v += d.step) out.push(Math.round(v * 100) / 100)
  return out
}

/** The weights in use at a place. */
export const rack = (p: Place): number[] => (p.dumbbells ? rackAll(p.dumbbells).filter((v) => !p.dumbbells!.hidden.includes(v)) : [])

export const currentPlace = (s: Settings): Place | null => (s.placeId === HOME ? null : s.places.find((p) => p.id === s.placeId) ?? null)
export const placeName = (s: Settings): string => currentPlace(s)?.name ?? 'Home gym'

/** The settings as they apply where the user trains now. */
export function atPlace(s: Settings): Settings {
  const p = currentPlace(s)
  if (!p) return s
  const gear: Record<string, boolean> = {}
  for (const id of [...KNOWN, ...s.customGear.map((g) => g.id)]) gear[id] = p.gear[id] === true
  if (!gear.bench) gear.incline = false
  return { ...s, gear, handles: 0, dumbbells: rack(p) }
}

const num = (x: unknown, lo: number, hi: number, or: number) => (Number.isFinite(Number(x)) ? Math.max(lo, Math.min(hi, Number(x))) : or)

/** Drop or repair places that can't be used (a hand-edited or old backup). */
export function validPlaces(list: unknown): Place[] {
  if (!Array.isArray(list)) return []
  const seen = new Set<string>([HOME])
  return list.flatMap((x): Place[] => {
    const p = x as Partial<Place> | null
    if (!p || typeof p.id !== 'string' || !p.id || seen.has(p.id)) return []
    seen.add(p.id)
    const d = p.dumbbells
    const min = num(d?.min, 1, 200, 5)
    return [{
      id: p.id, name: typeof p.name === 'string' && p.name.trim() ? p.name : 'Gym',
      gear: p.gear && typeof p.gear === 'object' ? p.gear : {},
      dumbbells: d ? { min, max: num(d.max, min, 200, Math.max(min, 50)), step: num(d.step, 1, 50, 5), hidden: Array.isArray(d.hidden) ? d.hidden : [] } : null,
    }]
  })
}
