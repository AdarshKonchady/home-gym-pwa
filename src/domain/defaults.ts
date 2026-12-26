import { isLegLevel } from './levels'
import { APARTMENT, HOME, validPlaces } from './places'
import type { Settings } from './types'

export const DEFAULT_SETTINGS: Settings = {
  pbStage: 1,
  pbHidden: [],
  pbMicro: null,
  plates: { '2.5': 4, '5': 2 },
  barKg: null,
  ezKg: null,
  handles: 2,
  gear: {},
  customGear: [],
  places: [APARTMENT],
  placeId: HOME,
  trainDays: [1, 2, 4, 5],
  foosballDays: [],
  legLevel: 'easy',
  weakLeg: null,
  carePhase: 'calm',
  carePhaseSince: null,
  defaultMinutes: 30,
  sound: true,
  voice: true,
  care: false,
  setupDone: false,
}

/** Fill in fields added after a user's settings were saved, and repair impossible values. */
export function migrateSettings(saved: Partial<Settings>): Settings {
  const s: Settings = { ...DEFAULT_SETTINGS, ...saved }
  const days = [...new Set(s.trainDays)].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
  s.trainDays = days.length === 4 ? days : DEFAULT_SETTINGS.trainDays
  s.foosballDays = [...new Set(s.foosballDays)].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
  if (!['calm', 'build', 'speed', 'maintain'].includes(s.carePhase)) s.carePhase = 'calm'
  if (!isLegLevel(s.legLevel)) s.legLevel = 'easy'
  if (s.weakLeg !== 'left' && s.weakLeg !== 'right') s.weakLeg = null
  s.handles = Math.max(0, Math.min(2, Math.round(Number(s.handles) || 0)))
  if (!Array.isArray(s.pbHidden)) s.pbHidden = []
  // Leave one micro weight in each handle unless chosen otherwise, so only the pin moves between sets.
  if (saved.pbMicro === undefined) s.pbMicro = 1
  else if (s.pbMicro !== null && ![0, 1, 2].includes(s.pbMicro as number)) s.pbMicro = 1
  if (!Array.isArray(s.customGear)) s.customGear = []
  if (typeof s.gear !== 'object' || s.gear == null) s.gear = {}
  s.places = validPlaces(saved.places ?? DEFAULT_SETTINGS.places)
  if (s.placeId !== HOME && !s.places.some((p) => p.id === s.placeId)) s.placeId = HOME
  delete s.dumbbells
  // Sessions are built around 20–30 minutes; the old 45-minute default moves to 30 once.
  if ((s.minutesV ?? 1) < 2) {
    if (s.defaultMinutes === 45) s.defaultMinutes = 30
    s.minutesV = 2
  }
  s.defaultMinutes = Math.max(20, Math.min(120, Math.round((Number(s.defaultMinutes) || 30) / 5) * 5))
  return s
}
