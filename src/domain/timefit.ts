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

/** Shortest rest a compound lift gets before its next set, and an isolation lift (paired lifts count the partner's work). */
export const PAIR_MIN_REST = { compound: MIN_COMPOUND_REST, isolation: 60 }
/** Rest after a round of paired lifts never drops below this, so breathing and setup still fit. */
export const PAIR_ROUND_REST = 45

/** Rest each lift in a block gets before its own next set: the round rest plus its partners' work. */
export function sameLiftRest(b: PlanBlock, s: Slot): number {
  if (b.items.length === 1) return b.restSec
  const others = b.items.filter((x) => x !== s).reduce((t, x) => t + workSec(x), 0)
  return b.restSec + others + SUPERSET_SWITCH_SEC
}

/** The round rest that still gives every lift in a paired block its minimum rest. */
export function pairedRest(items: Slot[]): number {
  const round = items.reduce((t, s) => t + workSec(s), 0) + SUPERSET_SWITCH_SEC
  const need = Math.max(...items.map((s) => (isCompound(s) ? PAIR_MIN_REST.compound : Math.min(s.restSec, PAIR_MIN_REST.isolation)) - (round - workSec(s))))
  return Math.max(PAIR_ROUND_REST, Math.ceil(need / 5) * 5)
}

const muscles = (s: Slot) => new Set([...exercise(s.exerciseId).primary, ...exercise(s.exerciseId).secondary])
/** Two lifts can share a block when neither's main muscles do the other's work. */
const clash = (a: Slot, b: Slot) => exercise(a.exerciseId).primary.some((m) => muscles(b).has(m)) || exercise(b.exerciseId).primary.some((m) => muscles(a).has(m))
const opposite = (a: Slot, b: Slot) => (COMPLEMENT[exercise(a.exerciseId).pattern] ?? []).includes(exercise(b.exerciseId).pattern)

/**
 * Cumulative cuts, gentlest first. Each yielded draft is shorter than or equal to the last.
 * Short sessions keep variety: lifts are paired back to back before any set is cut, sets come down
 * to 2–3 before any exercise is moved, and the day's two main lifts keep at least 3 sets.
 */
function* reductions(start: Draft, mainIds: string[], keep: string[] = []): Generator<Draft> {
  let d = clone(start)
  const singles = () => d.blocks.filter((b) => b.items.length === 1)
  const hasMain = (b: PlanBlock) => b.items.some((s) => mainIds.includes(s.exerciseId))
  const isMain = (b: PlanBlock) => b.items.length === 1 && mainIds.includes(b.items[0].exerciseId)
  const isoBlock = (b: PlanBlock) => !b.items.some(isCompound)
  // each level is a snapshot, so later cuts never change a level already handed out
  const step = function* () { yield clone(d) }

  const pairUp = (a: PlanBlock, b: PlanBlock) => {
    const items = [...a.items, ...b.items]
    const pair: PlanBlock = { items, sets: Math.min(a.sets, b.sets), restSec: 0 }
    setSets(pair, pair.sets)
    pair.restSec = pairedRest(pair.items)
    const ia = Math.min(d.blocks.indexOf(a), d.blocks.indexOf(b))
    d.blocks = d.blocks.filter((x) => x !== a && x !== b)
    d.blocks.splice(ia, 0, pair)
  }
  const find = (pool: PlanBlock[], ok: (a: Slot, b: Slot) => boolean): [PlanBlock, PlanBlock] | null => {
    for (const a of pool) {
      const b = pool.find((x) => x !== a && ok(a.items[0], x.items[0]))
      if (b) return [a, b]
    }
    return null
  }
  const trim = function* (pick: (b: PlanBlock) => boolean, floor: number) {
    for (let changed = true; changed;) {
      changed = false
      for (const b of [...d.blocks].reverse()) {
        if (pick(b) && b.sets > floor) { setSets(b, b.sets - 1); b.restSec = b.items.length > 1 ? pairedRest(b.items) : b.restSec; changed = true; yield* step(); break }
      }
    }
  }

  // 1. pair opposing secondary compound lifts (push+pull, squat/lunge+hinge)
  for (let found: [PlanBlock, PlanBlock] | null; (found = find(singles().filter((b) => !isoBlock(b) && !isMain(b)), opposite));) { pairUp(...found); yield* step() }
  // 2. an unpaired secondary compound takes a partner from a different muscle group (dips with curls)
  for (;;) {
    const comp = singles().find((b) => !isoBlock(b) && !isMain(b))
    const iso = comp && [...singles().filter(isoBlock)].reverse().find((b) => !clash(comp.items[0], b.items[0]))
    if (!comp || !iso) break
    pairUp(comp, iso)
    yield* step()
  }
  // 3. pair isolation lifts that don't work the same muscle (curls with raises, leg curls with calves)
  for (let found: [PlanBlock, PlanBlock] | null; (found = find(singles().filter(isoBlock), (a, b) => !clash(a, b)));) { pairUp(...found); yield* step() }
  // 4. the two main lifts, when they oppose each other, go back to back
  { const found = find(singles().filter(isMain), opposite); if (found) { pairUp(...found); yield* step() } }
  // 5. isolation sets down to 2, last first
  yield* trim(isoBlock, 2)
  // 6. secondary compound sets down to 3, main lifts down to 3
  yield* trim((b) => !isoBlock(b) && !hasMain(b), 3)
  yield* trim(hasMain, 3)
  // 7. shorter warm-up
  if (d.warmupSec > SHORT_WARMUP_SEC) { d.warmupSec = SHORT_WARMUP_SEC; yield* step() }
  // 8. secondary compound sets down to 2
  yield* trim((b) => !isoBlock(b) && !hasMain(b), 2)
  // 9. small lifts take turns: a block of them moves to the next session of this kind, last first
  for (;;) {
    const isos = [...d.blocks].reverse().filter(isoBlock)
    const iso = isos.find((b) => !b.items.some((s) => keep.includes(s.exerciseId))) ?? isos[0]
    if (!iso) break
    d.deferred.push(...iso.items)
    d.blocks = d.blocks.filter((x) => x !== iso)
    yield* step()
  }
  // 10. then partners of secondary compounds, then the secondary compounds themselves
  for (;;) {
    const b = [...d.blocks].reverse().find((x) => !hasMain(x) && x.items.some((s) => !isCompound(s)))
    if (!b) break
    d.deferred.push(...b.items.filter((s) => !isCompound(s)))
    b.items = b.items.filter(isCompound)
    b.restSec = b.items.length > 1 ? pairedRest(b.items) : MIN_COMPOUND_REST
    yield* step()
  }
  for (;;) {
    const sec = [...d.blocks].reverse().find((b) => !hasMain(b))
    if (!sec) break
    d.deferred.push(...sec.items)
    d.blocks = d.blocks.filter((x) => x !== sec)
    yield* step()
  }
  // 11. last resort: main lifts that don't oppose each other still go back to back
  const mains = singles().filter(isMain)
  if (mains.length === 2) { pairUp(mains[0], mains[1]); yield* step() }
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
    yield clone(d)
  }
  for (let rest = 150; rest <= MAX_COMPOUND_REST; rest += 30) {
    let changed = false
    for (const b of d.blocks) {
      if (b.items.length === 1 && isCompound(b.items[0]) && b.restSec < rest) { b.restSec = rest; changed = true }
    }
    if (changed) yield clone(d)
  }
}

function choose(full: Draft, mainIds: string[], extras: Slot[], target: number, keep: string[] = []) {
  const ups = [...expansions(full, extras)]
  const downs = [...reductions(full, mainIds, keep)]
  const levels = [...ups.reverse(), full, ...downs]
  const found = levels.find((l) => draftSec(l) <= target)
  return { chosen: found ?? levels[levels.length - 1], tooShort: !found, top: levels[0] }
}

/** Bring back moved lifts (most important first) at 2 sets while they still fit. */
function refill(chosen: Draft, target: number): Draft {
  let d = clone(chosen)
  const left = [...chosen.deferred].reverse()
  const used = new Set<string>()
  const take = (trial: Draft, ids: string[]) => { trial.deferred = trial.deferred.filter((x) => !ids.includes(x.exerciseId)); ids.forEach((id) => used.add(id)) }
  for (const slot of left) {
    if (used.has(slot.exerciseId)) continue
    // spare minutes go to two small lifts back to back when they work different muscles
    const partner = isCompound(slot) ? undefined : left.find((o) => o !== slot && !used.has(o.exerciseId) && !isCompound(o) && !clash(slot, o))
    if (partner) {
      const items = [{ ...slot, sets: 2 }, { ...partner, sets: 2 }]
      const trial = clone(d)
      trial.blocks.push({ items, sets: 2, restSec: pairedRest(items) })
      if (draftSec(trial) <= target) { take(trial, [slot.exerciseId, partner.exerciseId]); d = trial; continue }
    }
    const trial = clone(d)
    trial.blocks.push({ items: [{ ...slot, sets: 2 }], sets: 2, restSec: slot.restSec })
    if (draftSec(trial) <= target) { take(trial, [slot.exerciseId]); d = trial }
  }
  return d
}

/**
 * Fit a day's session into `minutes`, protecting what drives muscle growth: every muscle keeps
 * some hard sets. Lifts are paired back to back first, then sets come down to 2–3; on the shortest
 * sessions small lifts take turns between sessions. Longer sessions add extras, then rest, never filler sets.
 * `carried` are lifts an earlier short session moved on: they come back first when time is short.
 */
export function fitSession(t: DayTemplate, minutes: number, carried: Slot[] = []): SessionPlan {
  const plan = fitPlain(t, minutes, carried)
  const quick = quickerDay(t)
  if (!quick || draftSec(fullDraft(t)) <= minutes * 60) return plan
  const alt = fitPlain(quick.t, minutes, carried)
  const moves = (p: SessionPlan) => p.blocks.reduce((n, b) => n + b.items.length, 0)
  if (alt.tooShort || planSets(alt) < planSets(plan) || (planSets(alt) === planSets(plan) && moves(alt) <= moves(plan))) return plan
  return { ...alt, dayId: t.id, swapped: quick.swapped }
}

/**
 * One-legged lifts take twice as long. When a day has more than one, every one after the first
 * can become the two-legged version of the same move (same pattern, no extra gear) on a short day.
 */
export function quickerDay(t: DayTemplate): { t: DayTemplate; swapped: { from: string; to: string }[] } | null {
  const swapped: { from: string; to: string }[] = []
  let seen = 0
  const slots = t.slots.map((sl) => {
    const ex = exercise(sl.exerciseId)
    if (ex.kind !== 'compound' || !ex.perSide) return sl
    if (seen++ === 0) return sl
    const to = ex.swaps.map((id) => exercise(id)).find((x) => x.kind === 'compound' && !x.perSide && x.pattern === ex.pattern && !(x.requires?.length) && !t.slots.some((o) => o.exerciseId === x.id))
    if (!to) return sl
    swapped.push({ from: sl.exerciseId, to: to.id })
    return { ...sl, exerciseId: to.id }
  })
  return swapped.length ? { t: { ...t, slots }, swapped } : null
}

function fitPlain(t: DayTemplate, minutes: number, carried: Slot[] = []): SessionPlan {
  const full = fullDraft(t)
  const mainIds = mainLifts(t)
  const target = minutes * 60
  let { chosen, tooShort, top } = choose(full, mainIds, [...carried, ...t.extras], target)
  // small lifts take turns: work carried from last time goes in ahead of today's own small lifts
  const turns = carried.filter((c) => !isCompound(c) && !t.slots.some((s) => s.exerciseId === c.exerciseId))
  if (!tooShort && turns.length && chosen.deferred.some((s) => !isCompound(s)) && chosen !== top) {
    const comp = full.blocks.filter((b) => b.items.some(isCompound))
    const iso = full.blocks.filter((b) => !b.items.some(isCompound))
    const mixed: Draft = { ...clone(full), blocks: [...comp, ...turns.map((c) => single({ ...c, sets: Math.max(c.sets, 2) })), ...iso].map((b) => ({ ...b, items: b.items.map((x) => ({ ...x })) })) }
    const alt = choose(mixed, mainIds, [], target, turns.map((c) => c.exerciseId))
    if (!alt.tooShort && planSetsOf(alt.chosen) >= planSetsOf(chosen)) {
      chosen = alt.chosen
      chosen.added = turns.filter((c) => chosen.blocks.some((b) => b.items.some((x) => x.exerciseId === c.exerciseId))).map((c) => c.exerciseId)
      // carried lifts that wait again are already on the carry list
      chosen.deferred = chosen.deferred.filter((x) => !turns.some((c) => c.exerciseId === x.exerciseId))
    }
  }
  if (!tooShort && chosen.deferred.length) chosen = refill(chosen, target)
  const est = draftSec(chosen)
  const spare = chosen === top ? Math.floor((target - est) / 60) : 0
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

const planSetsOf = (d: Draft) => d.blocks.reduce((t, b) => t + b.sets * b.items.length, 0)

/** Seconds of treadmill walking that open the warm-up; it fits inside the warm-up time, never the lifting time. */
export const treadmillWalkSec = (warmupSec: number) => (warmupSec >= WARMUP_SEC ? 120 : warmupSec >= SHORT_WARMUP_SEC ? 60 : 0)

export function planSets(p: SessionPlan): number {
  return p.blocks.reduce((t, b) => t + b.sets * b.items.length, 0)
}

/** Minutes the day takes as written: nothing paired, trimmed or padded. */
export const naturalMinutes = (t: DayTemplate) => Math.ceil(draftSec(fullDraft(t)) / 60)

export function shortestMinutes(t: DayTemplate): number {
  const downs = [...reductions(fullDraft(t), mainLifts(t))]
  return Math.ceil(draftSec(downs[downs.length - 1] ?? fullDraft(t)) / 60)
}
