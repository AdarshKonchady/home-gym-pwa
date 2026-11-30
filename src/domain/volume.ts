import { exercise } from './exercises'
import type { DayTemplate, Exercise, Muscle } from './types'

export const MUSCLES: [Muscle, string][] = [
  ['chest', 'Chest'], ['back', 'Back'], ['shoulders', 'Front/side delts'], ['reardelts', 'Rear delts'],
  ['biceps', 'Biceps'], ['triceps', 'Triceps'], ['forearms', 'Forearms'],
  ['quads', 'Quads'], ['hamstrings', 'Hamstrings'], ['glutes', 'Glutes'], ['calves', 'Calves'], ['abs', 'Abs'],
]

/** A set counts fully for the muscles a move targets and half for the ones that help (presses for triceps, rows for biceps). */
export function setCredit(ex: Exercise, m: Muscle): number {
  return ex.primary.includes(m) ? 1 : ex.secondary.includes(m) ? 0.5 : 0
}

export const emptyCounts = (): Record<Muscle, number> => Object.fromEntries(MUSCLES.map(([m]) => [m, 0])) as Record<Muscle, number>

/** Planned hard sets per muscle for a week of day templates. */
export function weeklyVolume(days: DayTemplate[]): Record<Muscle, number> {
  const out = emptyCounts()
  for (const d of days) for (const s of d.slots) {
    const ex = exercise(s.exerciseId)
    for (const [m] of MUSCLES) out[m] += s.sets * setCredit(ex, m)
  }
  return out
}

/** Direct and half-credit sets per muscle for logged sets. */
export function loggedVolume(exerciseIds: string[]): { direct: Record<Muscle, number>; half: Record<Muscle, number> } {
  const direct = emptyCounts()
  const half = emptyCounts()
  for (const id of exerciseIds) {
    const ex = exercise(id)
    for (const m of ex.primary) direct[m] += 1
    for (const m of ex.secondary) if (!ex.primary.includes(m)) half[m] += 0.5
  }
  return { direct, half }
}
