import { isExtraDay } from './program'
import type { DayTemplate } from './types'

/** A week plan: day of week (0 = Sunday) → day template id, or null for a rest day. */
export type Week = Record<number, string | null>

/** Days of the week in Monday-first order. */
export const MON_FIRST = [1, 2, 3, 4, 5, 6, 0]
const pos = (d: number) => MON_FIRST.indexOf(d)

/** Days after `today` in the same Monday–Sunday week. */
export const laterThisWeek = (today: number) => MON_FIRST.slice(pos(today) + 1)

export interface SwapResult {
  week: Week
  /** The day that was planned for today and where it went (`to: null` when no free day was left). */
  moved: { id: string; to: number | null } | null
  /** The day `id` was taken from, now a rest day (when today was a rest day). */
  freed: number | null
}

/**
 * Make `id` today's workout without losing a session. If `id` is planned later this week, the two days
 * trade places. Otherwise today's planned day moves to the next free day, avoiding foosball nights.
 */
export function swapInto(week: Week, today: number, id: string, foosball: number[] = []): SwapResult {
  const w: Week = { ...week }
  const cur = w[today] ?? null
  if (cur === id) return { week: w, moved: null, freed: null }
  const later = laterThisWeek(today)
  const from = later.find((d) => w[d] === id)
  w[today] = id
  if (from != null) {
    w[from] = cur
    return { week: w, moved: cur ? { id: cur, to: from } : null, freed: cur ? null : from }
  }
  if (!cur) return { week: w, moved: null, freed: null }
  const free = later.filter((d) => !w[d])
  const to = free.find((d) => !foosball.includes(d)) ?? free[0] ?? null
  if (to != null) w[to] = cur
  return { week: w, moved: { id: cur, to }, freed: null }
}

/**
 * The day to offer for a body-part choice: today's own day if it fits, else the next one of that kind
 * later this week, else the next one of that kind in the rotation.
 */
export function candidateFor(group: 'upper' | 'lower', week: Week, today: number, rotationNext: string[], tpl: (id: string) => DayTemplate): { id: string; from: number | null } {
  const isG = (id: string | null | undefined): id is string => !!id && !isExtraDay(id) && tpl(id).group === group
  if (isG(week[today])) return { id: week[today]!, from: today }
  const d = laterThisWeek(today).find((x) => isG(week[x]))
  if (d != null) return { id: week[d]!, from: d }
  return { id: rotationNext.find((x) => isG(x)) ?? rotationNext[0], from: null }
}

/** The rotation from `next` onward, wrapping round once. */
export function rotationFrom(rotation: string[], next: string): string[] {
  const i = Math.max(0, rotation.indexOf(next))
  return [...rotation.slice(i), ...rotation.slice(0, i)]
}

/** Days whose plan differs from the calendar's. */
export function swappedDays(base: Week, week: Week): number[] {
  return MON_FIRST.filter((d) => (base[d] ?? null) !== (week[d] ?? null))
}
