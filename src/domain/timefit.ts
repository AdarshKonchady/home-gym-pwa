import { exercise } from './exercises'
import type { DayTemplate, PlanBlock, SessionPlan, Slot } from './types'

export const WARMUP_SEC = 240
export const SHORT_WARMUP_SEC = 120
export const TRANSITION_SEC = 60
export const SUPERSET_SWITCH_SEC = 15
/** Matches the workout timer's 3-1-1 tempo. */
export const SEC_PER_REP = 5
export const FAST_SEC_PER_REP = 2
export const MIN_COMPOUND_REST = 120
export const MAX_COMPOUND_REST = 180

interface Draft {
  warmupSec: number
  transitionSec: number
  blocks: PlanBlock[]
  deferred: Slot[]
  added: string[]
}

const isCompound = (s: Slot) => exercise(s.exerciseId).kind === 'compound'

/** Seconds of work for one set (both sides for unilateral lifts). */
export function workSec(s: Slot): number {
  if (exercise(s.exerciseId).hold) return Math.round((s.repMin + s.repMax) / 2)
  const reps = Math.round((s.repMin + s.repMax) / 2)
  const one = reps * (exercise(s.exerciseId).fast ? FAST_SEC_PER_REP : SEC_PER_REP)
  return exercise(s.exerciseId).perSide ? one * 2 + 10 : one
}

export function blockSec(b: PlanBlock, transitionSec = TRANSITION_SEC): number {
  const round = b.items.reduce((t, s) => t + workSec(s), 0) + (b.items.length > 1 ? SUPERSET_SWITCH_SEC : 0)
  return b.sets * round + (b.sets - 1) * b.restSec + transitionSec
}

export function draftSec(d: Draft): number {
  return d.warmupSec + d.blocks.reduce((t, b) => t + blockSec(b, d.transitionSec), 0)
}

const clone = (d: Draft): Draft => ({
  warmupSec: d.warmupSec,
  transitionSec: d.transitionSec,
  blocks: d.blocks.map((b) => ({ ...b, items: b.items.map((s) => ({ ...s })) })),
  deferred: d.deferred.map((s) => ({ ...s })),
  added: [...d.added],
})

const single = (s: Slot): PlanBlock => ({ items: [{ ...s }], sets: s.sets, restSec: s.restSec })

function fullDraft(t: DayTemplate): Draft {
  return { warmupSec: t.warmupSec ?? WARMUP_SEC, transitionSec: t.transitionSec ?? TRANSITION_SEC, blocks: t.slots.map(single), deferred: [], added: [] }
}

function setSets(b: PlanBlock, n: number) {
  b.sets = n
  b.items.forEach((s) => { s.sets = n })
}

const COMPLEMENT: Record<string, string[]> = {
  push: ['pull'], pull: ['push'], squat: ['hinge'], lunge: ['hinge'], hinge: ['squat', 'lunge'],
}

/**
 * Cumulative cuts, gentlest first. Each yielded draft is shorter than or equal to the last.
 * The day's two main lifts keep all their sets and full rest until everything else has given way.
 */
function* reductions(start: Draft, mainIds: string[]): Generator<Draft> {
  let d = clone(start)
  const singles = () => d.blocks.filter((b) => b.items.length === 1)
  const hasMain = (b: PlanBlock) => b.items.some((s) => mainIds.includes(s.exerciseId))
  const isMain = (b: PlanBlock) => b.items.length === 1 && mainIds.includes(b.items[0].exerciseId)

  const pairUp = (a: PlanBlock, b: PlanBlock, restSec: number) => {
    const pair: PlanBlock = { items: [...a.items, ...b.items], sets: Math.min(a.sets, b.sets), restSec }
    setSets(pair, pair.sets)
    const ia = Math.min(d.blocks.indexOf(a), d.blocks.indexOf(b))
    d.blocks = d.blocks.filter((x) => x !== a && x !== b)
    d.blocks.splice(ia, 0, pair)
  }
  const opposing = (pool: PlanBlock[]): [PlanBlock, PlanBlock] | null => {
    for (const a of pool) {
      const pa = exercise(a.items[0].exerciseId).pattern
      const b = pool.find((x) => x !== a && (COMPLEMENT[pa] ?? []).includes(exercise(x.items[0].exerciseId).pattern))
      if (b) return [a, b]
    }
    return null
  }

  // 1. isolation sets down to 2, last exercise first
  for (let changed = true; changed;) {
    changed = false
    for (const b of [...singles()].reverse()) {
      if (!isCompound(b.items[0]) && b.sets > 2) { setSets(b, b.sets - 1); changed = true; yield (d = clone(d)); break }
    }
  }
  // 2. pair isolation lifts into supersets
  for (;;) {
    const iso = singles().filter((b) => !isCompound(b.items[0]))
    if (iso.length < 2) break
    pairUp(iso[0], iso[1], Math.max(iso[0].restSec, iso[1].restSec))
    yield (d = clone(d))
  }
  // 3. pair opposing secondary compound lifts (push+pull, squat/lunge+hinge)
  for (;;) {
    const found = opposing(singles().filter((b) => isCompound(b.items[0]) && !isMain(b)))
    if (!found) break
    pairUp(found[0], found[1], MIN_COMPOUND_REST)
    yield (d = clone(d))
  }
  // 4. secondary compound sets down to 3, then 2, last first
  for (const floor of [3, 2]) {
    for (let changed = true; changed;) {
      changed = false
      for (const b of [...d.blocks].reverse()) {
        if (b.items.some(isCompound) && !hasMain(b) && b.sets > floor) { setSets(b, b.sets - 1); changed = true; yield (d = clone(d)); break }
      }
    }
  }
  // 5. move isolation work to a later day, last first
  for (;;) {
    const iso = [...d.blocks].reverse().find((b) => !b.items.some(isCompound))
    if (!iso) break
    d.deferred.push(...iso.items)
    d.blocks = d.blocks.filter((x) => x !== iso)
    yield (d = clone(d))
  }
  // 6. shorter warm-up
  if (d.warmupSec > SHORT_WARMUP_SEC) { d.warmupSec = SHORT_WARMUP_SEC; yield (d = clone(d)) }
  // 7. move secondary compound lifts to a later day
  for (;;) {
    const sec = [...d.blocks].reverse().find((b) => !hasMain(b))
    if (!sec) break
    d.deferred.push(...sec.items)
    d.blocks = d.blocks.filter((x) => x !== sec)
    yield (d = clone(d))
  }
  // 8. last resort for very short sessions: main lifts down to 3 sets, then paired
  for (let changed = true; changed;) {
    changed = false
    for (const b of [...singles()].reverse()) {
      if (isMain(b) && b.sets > 3) { setSets(b, b.sets - 1); changed = true; yield (d = clone(d)); break }
    }
  }
  for (;;) {
    const found = opposing(singles().filter(isMain)) ?? (singles().filter(isMain).length === 2 ? [singles().filter(isMain)[0], singles().filter(isMain)[1]] as [PlanBlock, PlanBlock] : null)
    if (!found) break
    pairUp(found[0], found[1], MIN_COMPOUND_REST)
    yield (d = clone(d))
  }
}

export function mainLifts(t: DayTemplate): string[] {
  return t.slots.filter(isCompound).slice(0, 2).map((s) => s.exerciseId)
}

/** Cumulative additions for longer sessions: useful extras, then longer compound rest. */
function* expansions(start: Draft, extras: Slot[]): Generator<Draft> {
  let d = clone(start)
  for (const x of extras) {
    if (d.blocks.some((b) => b.items.some((s) => s.exerciseId === x.exerciseId))) continue
    d.blocks.push(single(x))
    d.added.push(x.exerciseId)
    yield (d = clone(d))
  }
  for (let rest = 150; rest <= MAX_COMPOUND_REST; rest += 30) {
    let changed = false
    for (const b of d.blocks) {
      if (b.items.length === 1 && isCompound(b.items[0]) && b.restSec < rest) { b.restSec = rest; changed = true }
    }
    if (changed) yield (d = clone(d))
  }
}

/**
 * Fit a day's session into `minutes`, protecting what drives muscle growth:
 * big lifts keep their sets and rest longest; isolation work is trimmed, then supersetted,
 * then moved to a later day. Longer sessions add extras, then rest, never filler sets.
 */
export function fitSession(t: DayTemplate, minutes: number, carried: Slot[] = []): SessionPlan {
  const full = fullDraft(t)
  const ups = [...expansions(full, [...carried, ...t.extras])]
  const downs = [...reductions(full, mainLifts(t))]
  const levels = [...ups.reverse(), full, ...downs]
  const target = minutes * 60
  let chosen = levels.find((l) => draftSec(l) <= target)
  const tooShort = !chosen
  if (!chosen) chosen = levels[levels.length - 1]
  // fill pass: bring back moved lifts (most important first) at 2 sets if they still fit
  if (!tooShort && chosen.deferred.length) {
    let d = clone(chosen)
    for (const slot of [...chosen.deferred].reverse()) {
      const trial = clone(d)
      trial.blocks.push({ items: [{ ...slot, sets: 2 }], sets: 2, restSec: slot.restSec })
      trial.deferred = trial.deferred.filter((x) => x.exerciseId !== slot.exerciseId)
      if (draftSec(trial) <= target) d = trial
      // a big lift that can't come back keeps the small ones out too, so the day stays on compounds
      else if (isCompound(slot)) break
    }
    chosen = d
  }
  const est = draftSec(chosen)
  const spare = chosen === levels[0] ? Math.floor((target - est) / 60) : 0
  return {
    dayId: t.id,
    targetMinutes: minutes,
    estimatedSec: est,
    warmupSec: chosen.warmupSec,
    transitionSec: chosen.transitionSec,
    blocks: chosen.blocks,
    deferred: chosen.deferred,
    added: chosen.added,
    spareMinutes: spare >= 5 ? spare : 0,
    tooShort,
  }
}

export function planSets(p: SessionPlan): number {
  return p.blocks.reduce((t, b) => t + b.sets * b.items.length, 0)
}

export function shortestMinutes(t: DayTemplate): number {
  const downs = [...reductions(fullDraft(t), mainLifts(t))]
  return Math.ceil(draftSec(downs[downs.length - 1] ?? fullDraft(t)) / 60)
}
