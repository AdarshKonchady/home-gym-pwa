export type Muscle =
  | 'chest' | 'back' | 'shoulders' | 'reardelts' | 'biceps' | 'triceps' | 'forearms'
  | 'quads' | 'hamstrings' | 'glutes' | 'calves' | 'abs'

export type Pattern = 'push' | 'pull' | 'squat' | 'hinge' | 'lunge' | 'arms' | 'raise' | 'legs' | 'calves' | 'core'

/**
 * How a lift is loaded. Drives load steps and formatting.
 * `handle`: spin-lock dumbbell handles (load is per handle). `bodyweight-plus`: bodyweight with an optional
 * PowerBlock or backpack added (load is lb added).
 */
export type LoadKind = 'powerblock' | 'bar' | 'ezbar' | 'leg' | 'handle' | 'bodyweight' | 'bodyweight-plus'

/** Equipment a move can need. Built-in ids, or `custom-…` for equipment the user added. */
export type GearId = 'bench' | 'incline' | 'dumbbells' | 'leg' | 'tower' | 'stands' | 'treadmill' | 'bar' | 'ez' | 'handles' | (string & {})

/** Triceps-care phase: holds only, slow loaded lowering, fast light reps, then a light upkeep routine. */
export type CarePhase = 'calm' | 'build' | 'speed' | 'maintain'

export interface CustomGear { id: string; name: string }

/** A gym away from home (an apartment or hotel gym). Home itself is the rest of the settings. */
export interface Place {
  id: string
  name: string
  /** Fixed dumbbells on the rack, lb each; null when there are none. */
  dumbbells: { min: number; max: number; step: number; hidden: number[] } | null
  /** Stations the gym has. Unlike at home, anything not listed as true is missing. */
  gear: Record<string, boolean>
}

export type DemoKey =
  | 'bench-flat' | 'bench-incline' | 'pushup' | 'pullup' | 'chinup' | 'ohp-seated' | 'row-one-arm' | 'row-chest-supported'
  | 'curl-ez' | 'curl-incline' | 'dip' | 'skull-crusher' | 'lateral-raise'
  | 'goblet-squat' | 'split-squat' | 'split-stance' | 'rdl' | 'rdl-single' | 'step-up' | 'reverse-lunge'
  | 'leg-curl' | 'leg-extension' | 'calf-raise' | 'knee-raise' | 'leg-raise' | 'floor-leg-raise'
  | 'sit-stand' | 'glute-bridge' | 'dead-bug'
  | 'tri-iso' | 'kickback' | 'oh-extension' | 'forearm-rotation'

/** Which way the palms face: up (palm toward you in the demo), down (back of the hand), or neutral (thumbs up). */
export type Grip = 'up' | 'down' | 'neutral'

/** The joint to watch in the demo and the one cue that keeps it safe. */
export interface Watch { joint: 'sh' | 'elbow' | 'hand' | 'hip' | 'knee' | 'ankle' | null; cue: string }

export interface Exercise {
  id: string
  name: string
  kind: 'compound' | 'isolation'
  pattern: Pattern
  load: LoadKind
  primary: Muscle[]
  secondary: Muscle[]
  /** Unilateral: reps are per side, load is per hand. */
  perSide?: boolean
  /** Timed hold: the rep range is seconds. */
  hold?: boolean
  /** Fast reps (about 2 s each) instead of the 3-1-1 tempo. */
  fast?: boolean
  /** Starting load in the lift's own unit (lb per hand for PowerBlock, kg added for plates). */
  startLoad: number
  cues: string[]
  demo: DemoKey
  swaps: string[]
  /** Equipment this move needs; it is swapped out when any of it is missing. */
  requires?: GearId[]
  /** Grip shown in the demo when it differs from the animation's usual one. */
  grip?: Grip
  /** Joint to watch and its cue, when it differs from the animation's usual one. */
  watch?: Watch
}

export interface Slot {
  exerciseId: string
  sets: number
  repMin: number
  repMax: number
  restSec: number
  /** First weight to try here when it should be lighter than the exercise's usual one. */
  startLoad?: number
}

/** How hard the legs days are. Easy uses body weight only. */
export type LegLevel = 'easy' | 'medium' | 'hard'

export interface DayTemplate {
  id: string
  name: string
  group: 'upper' | 'lower'
  bias: string
  slots: Slot[]
  /** Added only when there is spare time, in order. */
  extras: Slot[]
  /** General warm-up time for this day (defaults to the standard warm-up). */
  warmupSec?: number
  /** Pause between exercises (defaults to a minute). */
  transitionSec?: number
}

export interface Settings {
  pbStage: 1 | 2 | 3
  /** PowerBlock settings (lb) the user can't or doesn't want to use. */
  pbHidden: number[]
  /** Micro weights left in each PowerBlock handle (0–2), so only the pin moves; null = change them as needed. */
  pbMicro?: number | null
  /** pbMicro was chosen on the Gear screen, not worked out from the weights logged. */
  pbMicroPicked?: boolean
  /** Plate size -> count owned. Keys are kg ("2.5") or pounds with a suffix ("5lb"). */
  plates: Record<string, number>
  /** Weighed bar weights; null = not weighed yet (a guess is used for charts and warm-ups). */
  barKg: number | null
  ezKg: number | null
  /** Spin-lock dumbbell handles owned (0, 1 or 2). */
  handles: number
  /** Which pieces of equipment are owned. Missing keys count as owned. */
  gear: Record<string, boolean>
  customGear: CustomGear[]
  /** Gyms away from home. */
  places: Place[]
  /** Where the user trains now: 'home' or a place id. */
  placeId: string
  /** Dumbbells at the current place (lb). Worked out by `atPlace`, never saved; missing at home. */
  dumbbells?: number[]
  /** Training days (JS getDay: Sun=0 … Sat=6), exactly four. */
  trainDays: number[]
  /** Nights the user plays foosball. */
  foosballDays: number[]
  /** How hard the legs days are. */
  legLevel: LegLevel
  /** The weaker leg goes first and sets the reps for both. */
  weakLeg?: 'left' | 'right' | null
  carePhase: CarePhase
  /** When the current care phase started (ms). */
  carePhaseSince: number | null
  defaultMinutes: number
  /** Version of the session-length default the settings were migrated to. */
  minutesV?: number
  sound: boolean
  voice: boolean
  /** Triceps-care add-on: extra routine, pain checks, dips swapped out. */
  care: boolean
  setupDone: boolean
}

/** One block of a planned session: a single exercise or a superset pair. */
export interface PlanBlock {
  items: Slot[]
  sets: number
  restSec: number
}

export interface SessionPlan {
  dayId: string
  targetMinutes: number
  estimatedSec: number
  warmupSec: number
  /** A treadmill walk that opens the warm-up, inside the warm-up time (when a treadmill is owned). */
  walkSec?: number
  /** Pause between exercises; older saved plans don't have it. */
  transitionSec?: number
  blocks: PlanBlock[]
  deferred: Slot[]
  added: string[]
  /** Minutes left unused because more sets would not help growth. */
  spareMinutes: number
  tooShort: boolean
  /** One-legged lifts swapped for a two-legged version of the same move to fit a short session. */
  swapped?: { from: string; to: string }[]
  /** Level of a legs day when it was planned. */
  level?: LegLevel
  /** Training-cycle context the plan was built for. */
  cycle?: CycleInfo
}

export interface CycleInfo {
  /** 1-based training week since the program started. */
  week: number
  /** 1–6 within the current block; week 6 is the deload. */
  weekInBlock: number
  deload: boolean
  /** Extra sets added by the volume ramp this week (0–2). */
  rampLevel: number
}

export interface SetLog {
  id?: number
  sessionId: number
  exerciseId: string
  setIndex: number
  load: number
  reps: number
  rir: number
  at: number
}

export interface ProgressState {
  exerciseId: string
  load: number
  /** Rep goal per set for next session. */
  repGoal: number[]
  stallCount: number
  topStreak: number
  lastTotalReps: number
  resets: number
  /** Completed sessions with this lift; under 2 means weights are still being calibrated. */
  sessions?: number
  /** When the load last went up (care Build phase allows one step a week). */
  lastUpAt?: number
  note?: string
}
