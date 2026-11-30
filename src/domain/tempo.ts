/**
 * One clock for a set: the get-ready count, each rep's lower / hold / lift, the switch between sides,
 * and the point in the demo loop to draw. The figure, the big cue word, the beeps and the voice all
 * read from this, so they can't drift apart.
 */
export type TempoKind = 'lower' | 'hold' | 'lift'
export interface TempoSeg { kind: TempoKind; sec: number }
/** Which half of the rep comes first, as the demo draws it: presses and squats lower first, pulls and curls lift first. */
export type TempoOrder = 'lower' | 'lift'

/** Seconds to hear the set read out, then a 3-2-1 count. */
export const INTRO_SEC = 4
export const COUNT_SEC = 3
export const READY_SEC = INTRO_SEC + COUNT_SEC
/** Pause to change sides on one-sided moves. */
export const SWITCH_SEC = 3

export function tempoSegs(order: TempoOrder, fast = false): TempoSeg[] {
  if (fast) return order === 'lift' ? [{ kind: 'lift', sec: 1 }, { kind: 'lower', sec: 1 }] : [{ kind: 'lower', sec: 1 }, { kind: 'lift', sec: 1 }]
  return order === 'lift'
    ? [{ kind: 'lift', sec: 1 }, { kind: 'hold', sec: 1 }, { kind: 'lower', sec: 3 }]
    : [{ kind: 'lower', sec: 3 }, { kind: 'hold', sec: 1 }, { kind: 'lift', sec: 1 }]
}

export const repSecOf = (segs: TempoSeg[]) => segs.reduce((t, s) => t + s.sec, 0)

/** Seconds of work in a set at this tempo, not counting the get-ready count. */
export const setSecOf = (segs: TempoSeg[], reps: number, sides = 1) => repSecOf(segs) * reps * sides + SWITCH_SEC * (sides - 1)

export interface TempoState {
  stage: 'intro' | 'count' | 'rep' | 'switch' | 'done'
  /** 3, 2, 1 during the count. */
  count: number
  /** Rep on the current side, from 1. */
  rep: number
  /** Side 1 or 2 on one-sided moves. */
  side: number
  kind: TempoKind | null
  /** Whole second within the phase, from 1 (so "two", "three" while lowering). */
  beat: number
  /** How far through the current phase (0–1) and through the rep (0–1). */
  phaseFrac: number
  repFrac: number
  /** Seconds since the first rep started (0 before). */
  setSec: number
  /** Point in the demo loop (0–1) that matches this moment. */
  u: number
}

// where each phase sits in the demo's 5.2 s loop (see lowerFirst / liftFirst in demo/geometry)
const LOOP: Record<TempoOrder, Record<TempoKind, [number, number]>> = {
  lower: { lower: [0.06, 0.56], hold: [0.62, 0.12], lift: [0.74, 0.2] },
  lift: { lift: [0.06, 0.2], hold: [0.26, 0.12], lower: [0.38, 0.56] },
}
export const demoU = (order: TempoOrder, kind: TempoKind, frac: number) => {
  const [from, span] = LOOP[order][kind]
  return from + span * Math.min(1, Math.max(0, frac))
}

/** Where a set stands `t` seconds after its screen opened. */
export function tempoAt(t: number, segs: TempoSeg[], order: TempoOrder, reps: number, sides = 1): TempoState {
  const base: TempoState = { stage: 'intro', count: 0, rep: 1, side: 1, kind: null, beat: 0, phaseFrac: 0, repFrac: 0, setSec: 0, u: 0.03 }
  if (t < INTRO_SEC) return base
  if (t < READY_SEC) return { ...base, stage: 'count', count: Math.ceil(READY_SEC - t) }
  const s = t - READY_SEC
  const rs = repSecOf(segs)
  const sideSec = rs * reps
  const total = setSecOf(segs, reps, sides)
  if (s >= total) return { ...base, stage: 'done', rep: reps, side: sides, setSec: total, u: 0.03 }
  let side = 1
  let inSide = s
  if (sides > 1 && s >= sideSec) {
    if (s < sideSec + SWITCH_SEC) return { ...base, stage: 'switch', rep: reps, side: 1, setSec: s, u: 0.03 }
    side = 2
    inSide = s - sideSec - SWITCH_SEC
  }
  const rep = Math.min(reps, Math.floor(inSide / rs) + 1)
  let inRep = inSide - (rep - 1) * rs
  for (const seg of segs) {
    if (inRep < seg.sec || seg === segs[segs.length - 1]) {
      const frac = Math.min(1, inRep / seg.sec)
      return { stage: 'rep', count: 0, rep, side, kind: seg.kind, beat: Math.min(seg.sec, Math.floor(inRep) + 1), phaseFrac: frac, repFrac: (inSide - (rep - 1) * rs) / rs, setSec: s, u: demoU(order, seg.kind, frac) }
    }
    inRep -= seg.sec
  }
  return base
}

/** The moment a cue should fire: one per phase, plus each extra second of a long phase. */
export const cueKey = (st: TempoState) =>
  st.stage === 'rep' ? `${st.side}:${st.rep}:${st.kind}:${st.beat}` : st.stage === 'count' ? `count:${st.count}` : st.stage

const WORDS = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty']
const word = (n: number) => WORDS[n] ?? String(n)

/**
 * What to say at a cue. The rep number is said on the way up, so it never sounds like a call to lift
 * while lowering. Fast reps say "Snap" on the lift.
 */
export function spokenCue(st: TempoState, reps: number, fast = false): string {
  if (st.stage === 'count') return word(st.count)
  if (st.stage === 'switch') return 'Switch sides'
  if (st.stage === 'done') return 'Set done'
  if (st.stage !== 'rep' || !st.kind) return ''
  if (st.kind === 'lower') return st.beat === 1 ? 'Down' : word(st.beat)
  if (st.kind === 'hold') return 'hold'
  const up = fast ? 'Snap' : 'Up'
  return st.rep === reps ? `${up}, last one` : `${up}, ${word(st.rep)}`
}

/** The big word on screen. */
export const cueWord = (st: TempoState, fast = false): string =>
  st.stage === 'count' ? String(st.count)
    : st.stage === 'intro' ? 'Get ready'
      : st.stage === 'switch' ? 'Switch sides'
        : st.stage === 'done' ? 'Done'
          : st.kind === 'lower' ? 'Lower' : st.kind === 'hold' ? 'Hold' : fast ? 'Snap' : 'Lift'
