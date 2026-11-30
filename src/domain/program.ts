import type { DayTemplate, Slot } from './types'

const s = (exerciseId: string, sets: number, repMin: number, repMax: number, restSec: number): Slot =>
  ({ exerciseId, sets, repMin, repMax, restSec })

export const BASE_DAYS: DayTemplate[] = [
  { id: 'upper-a', name: 'Upper A', group: 'upper', bias: 'strength bias',
    slots: [s('db-bench', 4, 6, 10, 150), s('pullup', 4, 6, 10, 150), s('db-shoulder-press', 3, 8, 12, 120),
      s('db-row', 3, 8, 12, 120), s('ez-curl', 3, 8, 12, 75), s('dips', 3, 8, 12, 120)],
    extras: [s('lateral-raise', 3, 12, 20, 60)] },
  { id: 'lower-a', name: 'Lower A', group: 'lower', bias: 'strength bias',
    slots: [s('split-squat', 4, 8, 12, 150), s('db-rdl', 3, 8, 12, 120), s('goblet-squat', 3, 10, 15, 120),
      s('leg-curl', 3, 10, 15, 75), s('sl-calf-raise', 3, 12, 20, 60), s('knee-raise', 3, 10, 15, 60)],
    extras: [s('leg-extension', 3, 12, 15, 60)] },
  { id: 'upper-b', name: 'Upper B', group: 'upper', bias: 'volume bias',
    slots: [s('incline-db-press', 4, 8, 12, 150), s('chinup', 3, 8, 12, 150), s('chest-supported-row', 3, 10, 12, 120),
      s('lateral-raise', 3, 12, 20, 60), s('incline-curl', 3, 10, 15, 60), s('skull-crusher', 3, 10, 15, 75)],
    extras: [s('dips', 2, 8, 12, 120)] },
  { id: 'lower-b', name: 'Lower B', group: 'lower', bias: 'volume bias',
    slots: [s('step-up', 3, 10, 12, 120), s('sl-rdl', 3, 10, 12, 120), s('reverse-lunge', 3, 10, 12, 120),
      s('leg-extension', 3, 12, 15, 75), s('calf-raise', 3, 15, 20, 60), s('hanging-leg-raise', 3, 8, 15, 60)],
    extras: [s('leg-curl', 2, 10, 15, 60)] },
]

/** Triceps-care routines: not part of the training rotation. */
export const CARE_DAYS: DayTemplate[] = [
  { id: 'care-triceps', name: 'Triceps care', group: 'upper', bias: 'strength routine', warmupSec: 60,
    slots: [s('tri-iso-hold', 3, 30, 45, 30), s('db-kickback', 2, 12, 15, 30), s('close-grip-pushup', 2, 8, 12, 60),
      s('oh-tri-ext', 2, 12, 15, 45), s('forearm-rotation', 2, 12, 15, 30)],
    extras: [] },
  { id: 'care-foosball', name: 'Foosball warm-up', group: 'upper', bias: 'before you play', warmupSec: 0,
    slots: [s('tri-iso-hold', 2, 30, 30, 30), s('forearm-rotation', 1, 10, 10, 30)],
    extras: [] },
]

export const isCareDay = (id: string) => id.startsWith('care-')

/** While triceps care is on, these lifts are swapped for gentler ones. */
export const CARE_SWAPS: Record<string, string> = { dips: 'close-grip-pushup' }

/** Mon=1 … Sun=0 (JS getDay) -> day id, or null for rest. */
export const WEEK: Record<number, string | null> = { 1: 'upper-a', 2: 'lower-a', 3: null, 4: 'upper-b', 5: 'lower-b', 6: null, 0: null }

export const WEEK_LABELS: [number, string][] = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']]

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

export function baseDay(id: string): DayTemplate {
  const d = BASE_DAYS.find((x) => x.id === id) ?? CARE_DAYS.find((x) => x.id === id)
  if (!d) throw new Error(`Unknown day ${id}`)
  return d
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

/** The day scheduled for a date, or the next training day after a rest day. */
export function dayForDate(date: Date): { dayId: string; scheduled: boolean } {
  const today = WEEK[date.getDay()]
  if (today) return { dayId: today, scheduled: true }
  for (let i = 1; i <= 7; i++) {
    const next = WEEK[(date.getDay() + i) % 7]
    if (next) return { dayId: next, scheduled: false }
  }
  return { dayId: 'upper-a', scheduled: false }
}

export const DELOAD_EVERY_WEEKS = 6
export const WEEKLY_SET_TARGET = { min: 10, max: 20 }
