import type { Exercise, GearId, LoadKind, Settings } from './types'

const PB_STAGE1 = [5, 7.5, 10, 15, 17.5, 20, 25, 27.5, 30, 35, 37.5, 40, 45, 47.5, 50]
const PB_STAGE2 = [55, 57.5, 60, 65, 67.5, 70]
const PB_STAGE3 = [75, 77.5, 80, 85, 87.5, 90]

export const LB = 0.45359237
/** Used for charts, warm-ups and bar-vs-dumbbell checks until a bar is weighed. */
export const BAR_GUESS_KG = 7
export const EZ_GUESS_KG = 6
/** A next weight more than this much heavier is too big a jump for small lifts: reps build first. */
export const JUMP_LIMIT = 0.1

const r2 = (x: number) => Math.round(x * 100) / 100

/** How many 2.5 lb micro weights sit in each handle for a PowerBlock setting (0, 1 or 2). */
export const pbMicroOf = (v: number) => Math.round((((v - 5) % 10) + 10) % 10 / 2.5)

/**
 * Every real PowerBlock Elite EXP setting (lb per hand) for the stages owned. With `micro` set, only
 * the settings reached with that many micro weights left in each handle, so only the pin moves.
 */
export function powerblockSettings(stage: 1 | 2 | 3, hidden: number[] = [], micro: number | null = null): number[] {
  const all = [...PB_STAGE1, ...(stage >= 2 ? PB_STAGE2 : []), ...(stage >= 3 ? PB_STAGE3 : [])]
  const fits = micro == null ? all : all.filter((v) => pbMicroOf(v) === micro)
  const shown = fits.filter((v) => !hidden.includes(v))
  return shown.length ? shown : fits.length ? fits.slice(0, 1) : all.slice(0, 1)
}

/** Every setting for the stage, hidden ones included (for the Gear chips). */
export function allPowerblockSettings(stage: 1 | 2 | 3): number[] {
  return powerblockSettings(stage)
}

/** Jumps bigger than 2.5 lb between the settings in use, e.g. "10→15". */
export function powerblockGaps(stage: 1 | 2 | 3, hidden: number[] = [], micro: number | null = null): string[] {
  const s = powerblockSettings(stage, hidden, micro)
  const out: string[] = []
  for (let i = 1; i < s.length; i++) if (s[i] - s[i - 1] > 2.5) out.push(`${s[i - 1]}→${s[i]}`)
  return out
}

/** Plate key ("2.5" kg or "5lb") -> kg. */
export function plateKg(key: string): number {
  return key.endsWith('lb') ? r2(Number(key.slice(0, -2)) * LB) : Number(key)
}

export function plateLabel(key: string): string {
  return key.endsWith('lb') ? `${key.slice(0, -2)} lb` : `${key} kg`
}

/** Plate keys sorted heaviest first. */
export function plateKeys(plates: Record<string, number>): string[] {
  return Object.keys(plates).sort((a, b) => plateKg(b) - plateKg(a))
}

function subsetSums(list: number[]): number[] {
  let sums = new Set<number>([0])
  for (const p of list) {
    const next = new Set(sums)
    for (const s of sums) next.add(r2(s + p))
    sums = next
  }
  return [...sums].sort((a, b) => a - b)
}

/** One entry per matching pair of plates, as the kg of one plate. */
function pairs(plates: Record<string, number>): number[] {
  const out: number[] = []
  for (const [key, count] of Object.entries(plates)) for (let i = 0; i < Math.floor(count / 2); i++) out.push(plateKg(key))
  return out
}

/** Added plate loads (kg) that can be put on a bar evenly: plates go on in matching pairs. */
export function barLoads(plates: Record<string, number>): number[] {
  return subsetSums(pairs(plates).map((p) => r2(p * 2)))
}

/** Loads (kg) for the bench leg attachment, which takes plates on one horn. */
export function legLoads(plates: Record<string, number>): number[] {
  const all: number[] = []
  for (const [key, count] of Object.entries(plates)) for (let i = 0; i < count; i++) all.push(plateKg(key))
  return subsetSums(all)
}

/**
 * Per-handle loads (kg) for spin-lock handles. With a pair, both handles get the same plates,
 * so plates are shared out in matching pairs; a single handle can take any combination.
 */
export function handleLoads(plates: Record<string, number>, handles: number): number[] {
  return handles >= 2 ? subsetSums(pairs(plates)) : legLoads(plates)
}

/** Dumbbell weights (lb per hand) where the user is: the rack's fixed pairs, or the PowerBlocks at home. */
export function dumbbellSettings(s: Settings): number[] {
  if (s.dumbbells) return s.dumbbells.length ? s.dumbbells : [0]
  return powerblockSettings(s.pbStage, s.pbHidden, s.pbMicro ?? null)
}

export function loadSteps(kind: LoadKind, s: Settings): number[] {
  switch (kind) {
    case 'powerblock': return dumbbellSettings(s)
    case 'bar':
    case 'ezbar': return barLoads(s.plates)
    case 'leg': return legLoads(s.plates)
    case 'handle': return handleLoads(s.plates, s.handles)
    case 'bodyweight': return [0]
    case 'bodyweight-plus': return [...new Set([0, ...dumbbellSettings(s)])]
  }
}

export function snapLoad(kind: LoadKind, s: Settings, load: number): number {
  const steps = loadSteps(kind, s)
  let best = steps[0]
  for (const v of steps) if (Math.abs(v - load) < Math.abs(best - load)) best = v
  return best
}

/** Next heavier setting, or the same load when already at the cap. */
export function stepUp(kind: LoadKind, s: Settings, load: number): number {
  const steps = loadSteps(kind, s)
  return steps.find((v) => v > load + 1e-9) ?? steps[steps.length - 1]
}

export function stepDown(kind: LoadKind, s: Settings, load: number): number {
  const steps = loadSteps(kind, s)
  for (let i = steps.length - 1; i >= 0; i--) if (steps[i] < load - 1e-9) return steps[i]
  return steps[0]
}

export function maxLoad(kind: LoadKind, s: Settings): number {
  const steps = loadSteps(kind, s)
  return steps[steps.length - 1]
}

export const barWeight = (kind: LoadKind, s: Settings): number =>
  kind === 'bar' ? s.barKg ?? BAR_GUESS_KG : kind === 'ezbar' ? s.ezKg ?? EZ_GUESS_KG : 0

/** The whole weight moved in the lift's own unit: bars include the bar (guessed until weighed). */
export function effectiveLoad(kind: LoadKind, s: Settings, load: number): number {
  return r2(load + barWeight(kind, s))
}

/** Weight moved in kg (both hands for dumbbells), for comparing a dumbbell lift with a barbell one. */
export function totalKg(kind: LoadKind, s: Settings, load: number): number {
  if (kind === 'powerblock') return r2(load * 2 * LB)
  if (kind === 'bodyweight-plus') return r2(load * LB)
  if (kind === 'handle') return r2(load * Math.max(1, Math.min(2, s.handles)))
  return effectiveLoad(kind, s, load)
}

/** How much heavier the next setting is, as a fraction of the whole weight moved (0 at the cap). */
export function nextJump(kind: LoadKind, s: Settings, load: number): number {
  const up = stepUp(kind, s, load)
  if (up <= load) return 0
  const base = effectiveLoad(kind, s, load)
  return base > 0 ? (up - load) / base : Infinity
}

const fmt = (n: number) => String(Math.round(n * 10) / 10)

/** Plates per side for a bar load, e.g. "5 + 2.5 kg per side". */
export function platesPerSide(plates: Record<string, number>, addedKg: number): string {
  if (addedKg <= 0) return 'empty bar'
  return `${plateSet(plates, addedKg / 2, 2)} per side`
}

/** Greedy plate pick for `kg` using plates in groups of `group` (2 = matched pairs). */
function plateSet(plates: Record<string, number>, kg: number, group: number): string {
  let left = kg
  const used: string[] = []
  for (const key of plateKeys(plates)) {
    let n = Math.floor((plates[key] ?? 0) / group)
    const w = plateKg(key)
    while (n > 0 && left >= w - 0.01) {
      used.push(plateLabel(key))
      left -= w
      n--
    }
  }
  const allKg = used.every((u) => u.endsWith(' kg'))
  return allKg ? `${used.map((u) => u.replace(' kg', '')).join(' + ')} kg` : used.join(' + ')
}

export function formatLoad(kind: LoadKind, s: Settings, load: number): string {
  switch (kind) {
    case 'powerblock': return `${load} lb`
    case 'bar': return s.barKg != null ? `${fmt(s.barKg + load)} kg` : load > 0 ? `Bar + ${fmt(load)} kg` : 'Bar'
    case 'ezbar': return s.ezKg != null ? `${fmt(s.ezKg + load)} kg` : load > 0 ? `Bar + ${fmt(load)} kg` : 'Bar'
    case 'leg': return `${fmt(load)} kg`
    case 'handle':
      if (load <= 0) return s.handles >= 2 ? 'Empty handles' : 'Empty handle'
      return s.handles >= 2 ? `${fmt(load)} kg each` : `${fmt(load)} kg on one end`
    case 'bodyweight': return 'Bodyweight'
    case 'bodyweight-plus': return load > 0 ? `Bodyweight + ${load} lb` : 'Bodyweight'
  }
}

/** PowerBlock Elite EXP colour rails (Stage 1): each rail gives its base weight, +2.5 lb per micro weight in the handle (up to 2). */
const PB_RAILS: { base: number; colour: string; nth: string }[] = [
  { base: 15, colour: 'black', nth: '1st' }, { base: 25, colour: 'white', nth: '2nd' },
  { base: 35, colour: 'purple', nth: '3rd' }, { base: 45, colour: 'green', nth: '4th' },
]
export interface PbSetup { pin: string; micro: number | null }

/** Where the selector pin goes and how many 2.5 lb micro weights go in each handle for a PowerBlock weight. */
export function powerblockSetup(load: number): PbSetup {
  if (load <= 10) return { pin: 'out (handle only)', micro: Math.max(0, Math.round((load - 5) / 2.5)) }
  if (load > 50) return { pin: `at ${load} lb on the handle's chart`, micro: null }
  const rail = [...PB_RAILS].reverse().find((r) => load >= r.base) ?? PB_RAILS[0]
  return { pin: `in the ${rail.colour} rail (${rail.nth})`, micro: Math.round((load - rail.base) / 2.5) }
}

/** Plain steps to go from one PowerBlock weight to another (from = null when they're not set yet). */
export function powerblockSteps(from: number | null, to: number): string[] {
  const a = from == null ? null : powerblockSetup(from)
  const b = powerblockSetup(to)
  const out: string[] = []
  if (!a || a.pin !== b.pin) out.push(`Selector pin ${b.pin}`)
  if (b.micro != null && (!a || a.micro !== b.micro)) {
    out.push(b.micro === 0 ? 'Take the micro weights out of each handle' : `${b.micro} micro weight${b.micro > 1 ? 's' : ''} in each handle${a?.micro != null && a.micro !== b.micro ? ` (${b.micro > a.micro ? 'add' : 'remove'} ${Math.abs(b.micro - a.micro)})` : ''}`)
  }
  if (!out.length) out.push('Same setting as now')
  return out
}

/** What to set up before the set: PowerBlock setting or plates. */
export function setupHint(kind: LoadKind, s: Settings, load: number, ex?: Pick<Exercise, 'pattern'>): string {
  switch (kind) {
    case 'powerblock': return s.dumbbells ? `Take ${load} lb from the dumbbell rack` : `Set PowerBlocks to ${load} lb`
    case 'bar':
    case 'ezbar': return platesPerSide(s.plates, load)
    case 'leg': return load > 0 ? `${plateSet(s.plates, load, 1)} on the leg attachment` : 'No plates'
    case 'handle':
      if (load <= 0) return s.handles >= 2 ? 'Empty handles' : 'Empty dumbbell handle'
      return s.handles >= 2 ? `${plateSet(s.plates, load, 2)} on one end of each handle` : `${plateSet(s.plates, load, 1)} on one end of the handle, other end empty`
    case 'bodyweight': return 'No equipment to set up'
    case 'bodyweight-plus':
      if (load <= 0) return 'Bodyweight only'
      return ex?.pattern === 'push' ? `Wear a backpack with about ${load} lb in it` : s.dumbbells ? `Hold a ${load} lb dumbbell between your feet, or wear a backpack` : `Hold one PowerBlock at ${load} lb between your feet, or wear a backpack`
  }
}

/** A smaller-plate tip when a bar's next step is a big jump and the user owns nothing smaller. */
export function smallPlateTip(kind: LoadKind, s: Settings, load: number): string | null {
  if (kind !== 'bar' && kind !== 'ezbar') return null
  const jump = nextJump(kind, s, load)
  if (jump <= JUMP_LIMIT || !Number.isFinite(jump)) return null
  if (pairs(s.plates).some((p) => p <= 1.25)) return null
  return 'Tip: a pair of 1.25 kg plates would make this jump smaller.'
}

export const BUILT_IN_GEAR: { id: GearId; name: string; detail: string }[] = [
  { id: 'bench', name: 'Adjustable bench', detail: 'Presses, rows, split squats, step-ups' },
  { id: 'leg', name: 'Bench leg attachment', detail: 'Leg curl and leg extension' },
  { id: 'tower', name: 'Power tower', detail: 'Pull-ups, chin-ups, dips, knee raises' },
  { id: 'stands', name: 'Squat stands', detail: 'Barbell back squat' },
  { id: 'treadmill', name: 'Treadmill', detail: 'Warm-up walks and easy rest-day walks' },
]

export const GEAR_NAMES: Record<string, string> = {
  bench: 'bench', incline: 'bench that tilts up', dumbbells: 'dumbbells', leg: 'leg attachment', tower: 'power tower', stands: 'squat stands', treadmill: 'treadmill',
  bar: 'straight bar', ez: 'EZ bar', handles: 'spin-lock handles',
}

/** Owned unless switched off. Handles count as owned only when at least one is listed. */
export function hasGear(s: Settings, id: GearId): boolean {
  if (id === 'handles') return s.handles > 0
  if (id === 'dumbbells') return !s.dumbbells || s.dumbbells.length > 0
  if (id.startsWith('custom-')) return s.customGear.some((g) => g.id === id) && s.gear[id] !== false
  return s.gear[id] !== false
}

/** Equipment the move needs that the user doesn't have. */
export function missingGear(ex: Exercise, s: Settings): GearId[] {
  const need = new Set<GearId>(ex.requires ?? [])
  if (ex.load === 'powerblock') need.add('dumbbells')
  if (ex.load === 'bar') need.add('bar')
  if (ex.load === 'ezbar') need.add('ez')
  if (ex.load === 'handle') need.add('handles')
  if (ex.load === 'leg') need.add('leg')
  return [...need].filter((g) => !hasGear(s, g))
}

export const canDo = (ex: Exercise, s: Settings) => missingGear(ex, s).length === 0

export function gearName(id: GearId, s: Settings): string {
  return GEAR_NAMES[id] ?? s.customGear.find((g) => g.id === id)?.name ?? id
}

/**
 * Whether `to` is a fair swap for `from` with this gear. A barbell move is only offered when
 * bar plus plates can match the dumbbell weight being used (`fromLoad`).
 */
export function swapFits(from: Exercise, to: Exercise, s: Settings, fromLoad: number): boolean {
  if (!canDo(to, s)) return false
  if ((to.load === 'bar' || to.load === 'ezbar') && from.load !== to.load) {
    const need = totalKg(from.load, s, fromLoad)
    return effectiveLoad(to.load, s, maxLoad(to.load, s)) >= need
  }
  return true
}
