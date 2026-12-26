import { canDo, swapFits } from './equipment'
import { exercise, hasExercise } from './exercises'
import { levelDay } from './levels'
import type { CarePhase, DayTemplate, LegLevel, Settings, Slot } from './types'

const s = (exerciseId: string, sets: number, repMin: number, repMax: number, restSec: number): Slot =>
  ({ exerciseId, sets, repMin, repMax, restSec })

export const BASE_DAYS: DayTemplate[] = [
  { id: 'upper-a', name: 'Upper A', group: 'upper', bias: 'strength bias',
    slots: [s('db-bench', 4, 6, 10, 150), s('pullup', 4, 6, 10, 150), s('db-shoulder-press', 3, 8, 12, 120),
      s('db-row', 3, 8, 12, 120), s('lateral-raise', 3, 12, 20, 60), s('ez-curl', 3, 8, 12, 75), s('dips', 3, 8, 12, 120)],
    extras: [s('rear-delt-fly', 2, 12, 20, 60)] },
  { id: 'lower-a', name: 'Lower A', group: 'lower', bias: 'strength bias',
    slots: [s('split-squat', 4, 8, 12, 150), s('db-rdl', 3, 8, 12, 120), s('goblet-squat', 3, 10, 15, 120),
      s('leg-curl', 3, 10, 15, 75), s('sl-calf-raise', 5, 12, 20, 45), s('knee-raise', 4, 10, 15, 60)],
    extras: [s('leg-extension', 3, 12, 15, 60)] },
  { id: 'upper-b', name: 'Upper B', group: 'upper', bias: 'volume bias',
    slots: [s('incline-db-press', 4, 8, 12, 150), s('chinup', 3, 8, 12, 150), s('chest-supported-row', 3, 10, 12, 120),
      s('lateral-raise', 3, 12, 20, 60), s('rear-delt-fly', 3, 12, 20, 60), s('hammer-curl', 3, 10, 15, 60), s('skull-crusher', 3, 10, 15, 75)],
    extras: [s('dips', 2, 8, 12, 120)] },
  { id: 'lower-b', name: 'Lower B', group: 'lower', bias: 'volume bias',
    slots: [s('step-up', 3, 10, 12, 120), s('sl-rdl', 3, 10, 12, 120), s('reverse-lunge', 3, 10, 12, 120),
      s('leg-curl', 3, 10, 15, 75), s('leg-extension', 3, 12, 15, 75), s('calf-raise', 5, 15, 20, 45), s('hanging-leg-raise', 4, 8, 15, 60)],
    extras: [] },
]

/** A short extra session for arms and shoulders; it never moves the Upper/Lower rotation on. */
export const ARMS_DAY: DayTemplate = { id: 'arms', name: 'Arms & shoulders', group: 'upper', bias: 'extra session',
  slots: [s('hammer-curl', 3, 10, 15, 60), s('incline-curl', 3, 10, 15, 60), s('lateral-raise', 3, 12, 20, 45), s('oh-tri-ext', 3, 12, 15, 60)],
  extras: [s('rear-delt-fly', 2, 12, 20, 45)] }

/**
 * Three short days for bigger arms with legs in every session. They sit beside the four-day split:
 * pick one from Today, and the Upper/Lower rotation stays where it was.
 */
export const ARMS_LEGS_DAYS: DayTemplate[] = [
  { id: 'al-a', name: 'Arms + legs A', group: 'upper', bias: 'squat, press, arms',
    slots: [s('goblet-squat', 3, 8, 12, 90), s('db-bench', 3, 8, 12, 90), s('ez-curl', 3, 8, 12, 60), s('oh-tri-ext', 3, 10, 15, 60)], extras: [] },
  { id: 'al-b', name: 'Arms + legs B', group: 'upper', bias: 'hinge, row, arms',
    slots: [s('db-rdl', 3, 8, 12, 90), s('db-row', 3, 8, 12, 90), s('hammer-curl', 3, 8, 12, 60), s('close-grip-pushup', 3, 8, 15, 60)], extras: [] },
  { id: 'al-c', name: 'Arms + legs C', group: 'upper', bias: 'split squat, pull, arms',
    slots: [s('split-squat-floor', 3, 8, 12, 90), s('chinup', 3, 3, 8, 90), s('incline-curl', 3, 8, 12, 60), s('skull-crusher', 3, 10, 15, 60)], extras: [] },
]
export const isArmsLegs = (id: string) => id.startsWith('al-')
/** The arms + legs day after the last one done (A to start). */
export const nextArmsLegs = (last?: string) => ARMS_LEGS_DAYS[(ARMS_LEGS_DAYS.findIndex((d) => d.id === last) + 1) % ARMS_LEGS_DAYS.length].id

/** Sessions outside the four-day rotation: care work, the arms extra and the arms + legs days. */
export const isExtraDay = (id: string) => id === 'arms' || isArmsLegs(id) || id.startsWith('care-')

/** On a foosball night the arms session keeps the triceps light and fast. */
export function armsForGameNight(t: DayTemplate): DayTemplate {
  return { ...t, slots: t.slots.map((x) => (x.exerciseId === 'oh-tri-ext' ? s('fast-tri-ext', 2, 10, 10, 45) : x)) }
}

/**
 * Triceps-care routines by phase. Calm: holds only. Build: slow loaded lowering. Speed: adds fast, light
 * extensions (rollovers are fast). Maintain: a short upkeep routine once or twice a week.
 */
const CARE_ROUTINES: Record<CarePhase, Slot[]> = {
  calm: [s('tri-iso-hold', 3, 30, 45, 30), s('wrist-curl', 2, 15, 20, 30), s('reverse-wrist-curl', 2, 15, 20, 30), s('forearm-rotation', 2, 12, 15, 30)],
  build: [s('tri-iso-hold', 3, 30, 45, 30), s('oh-tri-ext', 2, 12, 15, 45), s('db-kickback', 2, 12, 15, 30),
    s('wrist-curl', 2, 15, 20, 30), s('reverse-wrist-curl', 2, 15, 20, 30), s('forearm-rotation', 2, 12, 15, 30)],
  speed: [s('tri-iso-hold', 2, 30, 45, 30), s('oh-tri-ext', 2, 12, 15, 45), s('fast-tri-ext', 2, 10, 10, 45),
    s('wrist-curl', 2, 15, 20, 30), s('reverse-wrist-curl', 2, 15, 20, 30), s('forearm-rotation', 2, 12, 15, 30)],
  maintain: [s('oh-tri-ext', 2, 12, 15, 45), s('fast-tri-ext', 2, 10, 10, 45), s('reverse-wrist-curl', 2, 15, 20, 30), s('forearm-rotation', 2, 12, 15, 30)],
}

const FOOSBALL_WARMUP: Record<CarePhase, Slot[]> = {
  calm: [s('wrist-circles', 1, 30, 30, 15), s('tri-iso-hold', 2, 30, 30, 30), s('forearm-rotation', 1, 8, 8, 30)],
  build: [s('wrist-circles', 1, 30, 30, 15), s('tri-iso-hold', 2, 30, 30, 30), s('forearm-rotation', 1, 8, 8, 30)],
  speed: [s('wrist-circles', 1, 30, 30, 15), s('tri-iso-hold', 1, 30, 30, 30), s('forearm-rotation', 1, 8, 8, 30), s('fast-tri-ext', 1, 10, 10, 30)],
  maintain: [s('wrist-circles', 1, 30, 30, 15), s('tri-iso-hold', 1, 30, 30, 30), s('forearm-rotation', 1, 8, 8, 30), s('fast-tri-ext', 1, 10, 10, 30)],
}

export const CARE_PHASES: { id: CarePhase; name: string; what: string; perWeek: number }[] = [
  { id: 'calm', name: 'Calm', perWeek: 3, what: 'Holds only for the triceps, plus light forearm work. For when the elbow is sore.' },
  { id: 'build', name: 'Build', perWeek: 3, what: 'Slow, loaded lowering and holds. Weights go up one small step a week at most.' },
  { id: 'speed', name: 'Speed', perWeek: 3, what: 'Adds a few fast, light extensions, since rollover shots are fast.' },
  { id: 'maintain', name: 'Maintain', perWeek: 2, what: 'Pain-free: one or two short sessions a week keep it that way.' },
]

/** The care routine for a phase (the care day itself follows the user's current phase). */
export const careRoutine = (p: CarePhase): Slot[] => CARE_ROUTINES[p]

let carePhase: CarePhase = 'calm'
/** The care routine follows the user's phase; set from settings before rendering. */
export function setCarePhase(p: CarePhase) { carePhase = p }
export const currentCarePhase = () => carePhase

function careDays(): DayTemplate[] {
  return [
    { id: 'care-triceps', name: 'Triceps care', group: 'upper', bias: `${CARE_PHASES.find((p) => p.id === carePhase)!.name} phase`, warmupSec: 60,
      slots: CARE_ROUTINES[carePhase], extras: [] },
    { id: 'care-foosball', name: 'Foosball warm-up', group: 'upper', bias: 'before you play', warmupSec: 0, transitionSec: 15,
      slots: FOOSBALL_WARMUP[carePhase], extras: [] },
  ]
}

export const isCareDay = (id: string) => id.startsWith('care-')

/** While triceps care is on, these lifts are swapped for gentler ones. */
export const CARE_SWAPS: Record<string, string> = { dips: 'close-grip-pushup', 'skull-crusher': 'oh-tri-ext' }

export const WEEK_LABELS: [number, string][] = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']]
export const DEFAULT_TRAIN_DAYS = [1, 2, 4, 5]
export const ROTATION = ['upper-a', 'lower-a', 'upper-b', 'lower-b']
const weekOrder = (d: number) => (d + 6) % 7

function permutations<T>(xs: T[]): T[][] {
  if (xs.length <= 1) return [xs]
  return xs.flatMap((x, i) => permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map((p) => [x, ...p]))
}

/** Direct triceps sets count fully, presses half: how hard a day is on the elbows. */
export function tricepsLoad(t: DayTemplate): number {
  return t.slots.reduce((n, sl) => {
    const ex = exercise(sl.exerciseId)
    return n + (ex.primary.includes('triceps') ? sl.sets : ex.secondary.includes('triceps') ? sl.sets / 2 : 0)
  }, 0)
}

/**
 * Place the four sessions on the chosen days. The day hardest on the triceps stays off foosball nights
 * and the day before them, and upper days stay off game nights where they can; upper and lower days
 * alternate where that doesn't cost the elbows.
 */
export function scheduleWeek(trainDays: number[], foosball: number[] = [], tpl: (id: string) => DayTemplate = day): Record<number, string | null> {
  const out: Record<number, string | null> = { 0: null, 1: null, 2: null, 3: null, 4: null, 5: null, 6: null }
  const daysSorted = [...new Set(trainDays)].filter((d) => d >= 0 && d <= 6).sort((a, b) => weekOrder(a) - weekOrder(b))
  if (daysSorted.length === 0) return out
  if (daysSorted.length !== ROTATION.length) {
    daysSorted.forEach((d, i) => { out[d] = ROTATION[i % ROTATION.length] })
    return out
  }
  const elbow = Object.fromEntries(ROTATION.map((id) => [id, tricepsLoad(tpl(id))]))
  const heaviest = Math.max(...Object.values(elbow))
  let best: string[] = ROTATION
  let bestScore = Infinity
  for (const order of permutations(ROTATION)) {
    let score = 0
    const rot = ROTATION.indexOf(order[0])
    const isRotation = order.every((id, i) => id === ROTATION[(rot + i) % 4])
    score += isRotation ? rot * 0.01 : 0.5
    order.forEach((id, i) => {
      const d = daysSorted[i]
      // game night itself matters most, the day before a little less
      if (foosball.includes(d)) score += elbow[id] >= heaviest ? 10 : elbow[id] > 0 ? 5 : 0
      else if (foosball.includes((d + 1) % 7)) score += elbow[id] >= heaviest ? 10 : elbow[id] > 0 ? 3 : 0
      const next = daysSorted[i + 1]
      if (next != null && (d + 1) % 7 === next && tpl(id).group === tpl(order[i + 1]).group) score += 2
    })
    if (score < bestScore) { bestScore = score; best = order }
  }
  daysSorted.forEach((d, i) => { out[d] = best[i] })
  return out
}

/** Rest days that suit a care session (not foosball nights), spread across the week. */
export function careDaysFor(trainDays: number[], foosball: number[], count: number): number[] {
  const rest = WEEK_LABELS.map(([d]) => d).filter((d) => !trainDays.includes(d) && !foosball.includes(d))
  if (rest.length <= count) return rest
  const step = rest.length / count
  return Array.from({ length: count }, (_, i) => rest[Math.floor(i * step)])
}

export type ProgramOverrides = Record<string, { slots: Slot[] }>

let overrides: ProgramOverrides = {}

/** Apply the user's edited days. Slots pointing at exercises that no longer exist are dropped. */
export function setProgramOverrides(o: ProgramOverrides | undefined, exists: (id: string) => boolean = () => true) {
  overrides = {}
  for (const [id, v] of Object.entries(o ?? {})) {
    const slots = v.slots.filter((s) => exists(s.exerciseId))
    if (slots.length) overrides[id] = { slots }
  }
}

let legLevel: LegLevel = 'hard'
/** Legs days follow the user's level; set from settings before rendering. */
export function setLegLevel(l: LegLevel) { legLevel = l }
export const isLegsDay = (id: string) => id === 'lower-a' || id === 'lower-b'

export function baseDay(id: string): DayTemplate {
  const d = BASE_DAYS.find((x) => x.id === id) ?? (id === ARMS_DAY.id ? ARMS_DAY : undefined) ?? ARMS_LEGS_DAYS.find((x) => x.id === id) ?? careDays().find((x) => x.id === id)
  if (!d) throw new Error(`Unknown day ${id}`)
  const easier = levelDay(id, legLevel)
  return easier ? { ...d, ...easier, extras: [] } : d
}

export function isEdited(id: string): boolean {
  return id in overrides
}

export function day(id: string): DayTemplate {
  const d = baseDay(id)
  const o = overrides[id]
  if (!o) return d
  return { ...d, slots: o.slots, extras: d.extras.filter((x) => !o.slots.some((s) => s.exerciseId === x.exerciseId)) }
}

/** Day order and default templates (ids are stable; use `day(id)` for the edited version). */
export const DAYS = BASE_DAYS

/** Current day templates with edits applied. */
export const days = (): DayTemplate[] => BASE_DAYS.map((d) => day(d.id))

export const DELOAD_EVERY_WEEKS = 6
export const WEEKLY_SET_TARGET = { min: 10, max: 20 }

/** Swap lifts that aggravate the triceps for gentler ones while triceps care is on. */
export function applyCare(t: DayTemplate): DayTemplate {
  const present = new Set(t.slots.map((x) => x.exerciseId))
  const swap = (x: Slot): Slot => {
    const to = CARE_SWAPS[x.exerciseId]
    return to && !present.has(to) ? { ...x, exerciseId: to } : x
  }
  return {
    ...t,
    slots: t.slots.filter((x) => !(CARE_SWAPS[x.exerciseId] && present.has(CARE_SWAPS[x.exerciseId]))).map(swap),
    extras: t.extras.filter((x) => !CARE_SWAPS[x.exerciseId]),
  }
}

export interface PlannedRow {
  /** The exercise in the (edited) day. */
  from: string
  /** What will actually be done, or null when it is dropped. */
  slot: Slot | null
  why: null | 'care' | 'gear'
}

/** Resolve each slot of a day: care swaps first, then equipment swaps (first listed swap the gear supports). */
function resolve(list: Slot[], settings: Partial<Settings>, care: boolean, taken: Set<string>, dropCareExtras = false): PlannedRow[] {
  const rows: PlannedRow[] = []
  for (const x of list) {
    let cur = x.exerciseId
    let why: PlannedRow['why'] = null
    if (care && CARE_SWAPS[cur]) {
      why = 'care'
      const to = CARE_SWAPS[cur]
      if (dropCareExtras || taken.has(to)) { rows.push({ from: x.exerciseId, slot: null, why }); continue }
      cur = to
      taken.add(to)
    }
    const ex = exercise(cur)
    if (settings.gear && !canDo(ex, settings as Settings)) {
      why = 'gear'
      const to = ex.swaps.filter(hasExercise).map(exercise).find((e) => !taken.has(e.id) && swapFits(ex, e, settings as Settings, ex.startLoad))
      if (!to) { rows.push({ from: x.exerciseId, slot: null, why }); continue }
      cur = to.id
      taken.add(cur)
    }
    rows.push({ from: x.exerciseId, slot: { ...x, exerciseId: cur }, why })
  }
  return rows
}

/** Each exercise of the day and what it becomes with care mode and the user's equipment. */
export function plannedRows(id: string, settings: Pick<Settings, 'care'> & Partial<Settings>): PlannedRow[] {
  const t = day(id)
  return resolve(t.slots, settings, settings.care && !isCareDay(id), new Set(t.slots.map((x) => x.exerciseId)))
}

/** The day as it will be trained: the user's edits, then care swaps, then equipment swaps. */
export function plannedDay(id: string, settings: Pick<Settings, 'care'> & Partial<Settings>): DayTemplate {
  const t = day(id)
  const care = settings.care && !isCareDay(id)
  const taken = new Set(t.slots.map((x) => x.exerciseId))
  const slots = resolve(t.slots, settings, care, taken).flatMap((r) => (r.slot ? [r.slot] : []))
  const extras = resolve(t.extras.filter((x) => !slots.some((y) => y.exerciseId === x.exerciseId)), settings, care, new Set(slots.map((x) => x.exerciseId)), true)
    .flatMap((r) => (r.slot ? [r.slot] : []))
  return { ...t, slots, extras }
}
