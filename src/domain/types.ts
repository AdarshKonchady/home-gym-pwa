export type Muscle =
  | 'chest' | 'back' | 'shoulders' | 'biceps' | 'triceps'
  | 'quads' | 'hamstrings' | 'glutes' | 'calves' | 'abs'

export type Pattern = 'push' | 'pull' | 'squat' | 'hinge' | 'lunge' | 'arms' | 'raise' | 'legs' | 'calves' | 'core'

/** How a lift is loaded. Drives load steps and formatting. */
export type LoadKind = 'powerblock' | 'bar' | 'ezbar' | 'leg' | 'handle' | 'bodyweight'

export type DemoKey =
  | 'bench-flat' | 'bench-incline' | 'pushup' | 'pullup' | 'chinup' | 'ohp-seated' | 'row-one-arm' | 'row-chest-supported'
  | 'curl-ez' | 'curl-incline' | 'dip' | 'skull-crusher' | 'lateral-raise'
  | 'goblet-squat' | 'split-squat' | 'rdl' | 'rdl-single' | 'step-up' | 'reverse-lunge'
  | 'leg-curl' | 'leg-extension' | 'calf-raise' | 'knee-raise' | 'leg-raise'
  | 'tri-iso' | 'kickback' | 'oh-extension' | 'forearm-rotation'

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
  /** Starting load in the lift's own unit (lb per hand for PowerBlock, kg added for plates). */
  startLoad: number
  cues: string[]
  demo: DemoKey
  swaps: string[]
}

export interface Slot {
  exerciseId: string
  sets: number
  repMin: number
  repMax: number
  restSec: number
}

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
}

export interface Settings {
  pbStage: 1 | 2 | 3
  /** Plate size in kg -> count owned. */
  plates: Record<string, number>
  barKg: number | null
  ezKg: number | null
  defaultMinutes: number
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
  blocks: PlanBlock[]
  deferred: Slot[]
  added: string[]
  /** Minutes left unused because more sets would not help growth. */
  spareMinutes: number
  tooShort: boolean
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
  note?: string
}
