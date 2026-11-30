import type { LoadKind, Settings } from './types'

const PB_STAGE1 = [5, 7.5, 10, 15, 17.5, 20, 25, 27.5, 30, 35, 37.5, 40, 45, 47.5, 50]
const PB_STAGE2 = [55, 57.5, 60, 65, 67.5, 70]
const PB_STAGE3 = [75, 77.5, 80, 85, 87.5, 90]

/** Every real PowerBlock Elite EXP setting (lb per hand) for the stages owned. */
export function powerblockSettings(stage: 1 | 2 | 3): number[] {
  return [...PB_STAGE1, ...(stage >= 2 ? PB_STAGE2 : []), ...(stage >= 3 ? PB_STAGE3 : [])]
}

function plateList(plates: Record<string, number>): number[] {
  const out: number[] = []
  for (const [size, count] of Object.entries(plates)) {
    for (let i = 0; i < count; i++) out.push(Number(size))
  }
  return out.sort((a, b) => b - a)
}

function subsetSums(list: number[]): number[] {
  let sums = new Set<number>([0])
  for (const p of list) {
    const next = new Set(sums)
    for (const s of sums) next.add(Math.round((s + p) * 100) / 100)
    sums = next
  }
  return [...sums].sort((a, b) => a - b)
}

/** Added plate loads (kg) that can be put on a bar evenly: plates go on in matching pairs. */
export function barLoads(plates: Record<string, number>): number[] {
  const pairs: number[] = []
  for (const [size, count] of Object.entries(plates)) {
    for (let i = 0; i < Math.floor(count / 2); i++) pairs.push(Number(size) * 2)
  }
  return subsetSums(pairs)
}

/** Loads (kg) for the bench leg attachment, which takes plates on one horn. */
export function legLoads(plates: Record<string, number>): number[] {
  return subsetSums(plateList(plates))
}

export function loadSteps(kind: LoadKind, s: Settings): number[] {
  switch (kind) {
    case 'powerblock': return powerblockSettings(s.pbStage)
    case 'bar':
    case 'ezbar': return barLoads(s.plates)
    case 'leg':
    case 'handle': return legLoads(s.plates)
    case 'bodyweight': return [0]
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

/** Plates per side for a bar load, e.g. "5 kg + 2.5 kg per side". */
export function platesPerSide(plates: Record<string, number>, addedKg: number): string {
  if (addedKg <= 0) return 'empty bar'
  const sizes = Object.keys(plates).map(Number).sort((a, b) => b - a)
  let left = addedKg / 2
  const used: string[] = []
  for (const size of sizes) {
    let n = Math.floor(plates[String(size)] / 2)
    while (n > 0 && left >= size - 1e-9) {
      used.push(`${size}`)
      left -= size
      n--
    }
  }
  return `${used.join(' + ')} kg per side`
}

export function formatLoad(kind: LoadKind, s: Settings, load: number): string {
  switch (kind) {
    case 'powerblock': return `${load} lb`
    case 'bar': return s.barKg != null ? `${s.barKg + load} kg` : load > 0 ? `Bar + ${load} kg` : 'Bar'
    case 'ezbar': return s.ezKg != null ? `${s.ezKg + load} kg` : load > 0 ? `Bar + ${load} kg` : 'Bar'
    case 'leg': return `${load} kg`
    case 'handle': return load > 0 ? `${load} kg on one end` : 'Empty handle'
    case 'bodyweight': return load > 0 ? `Bodyweight + ${load}` : 'Bodyweight'
  }
}

/** What to set up before the set: PowerBlock pin note or plates. */
export function setupHint(kind: LoadKind, s: Settings, load: number): string {
  switch (kind) {
    case 'powerblock': return `Set PowerBlocks to ${load} lb`
    case 'bar':
    case 'ezbar': return platesPerSide(s.plates, load)
    case 'leg': return load > 0 ? `${load} kg on the leg attachment` : 'No plates'
    case 'handle': return load > 0 ? `${load} kg on one end of the dumbbell handle, other end empty` : 'Empty dumbbell handle'
    case 'bodyweight': return 'no equipment to set up'
  }
}
