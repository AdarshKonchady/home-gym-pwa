import type { DemoKey, Exercise, Grip, Muscle, Watch } from '../domain/types'

/** How each animation holds the weight, unless the exercise says otherwise. */
export const DEMO_GRIP: Record<DemoKey, Grip | null> = {
  'bench-flat': 'down', 'bench-incline': 'down', pushup: 'down', pullup: 'down', chinup: 'up', 'ohp-seated': 'down',
  'row-one-arm': 'neutral', 'row-chest-supported': 'neutral', 'curl-ez': 'up', 'curl-incline': 'up', dip: 'neutral',
  'skull-crusher': 'down', 'lateral-raise': null, 'goblet-squat': 'neutral', 'split-squat': 'neutral', 'split-stance': 'neutral', rdl: 'neutral',
  'rdl-single': 'neutral', 'step-up': 'neutral', 'reverse-lunge': 'neutral', 'leg-curl': 'neutral', 'leg-extension': 'neutral',
  'calf-raise': 'neutral', 'knee-raise': 'neutral', 'leg-raise': 'down', 'floor-leg-raise': 'down', 'sit-stand': 'neutral', 'glute-bridge': 'down', 'dead-bug': 'neutral', 'tri-iso': 'down', kickback: 'neutral',
  'oh-extension': 'neutral', 'forearm-rotation': null,
}

/** The joint where form breaks most on each animation, and the cue that protects it. */
export const DEMO_WATCH: Record<DemoKey, Watch> = {
  'bench-flat': { joint: 'elbow', cue: 'Elbows about 45° from your body' },
  'bench-incline': { joint: 'elbow', cue: 'Elbows about 45° from your body' },
  pushup: { joint: 'elbow', cue: 'Elbows travel back toward your hips' },
  pullup: { joint: 'sh', cue: 'Shoulders down, away from your ears' },
  chinup: { joint: 'sh', cue: 'Shoulders down, away from your ears' },
  'ohp-seated': { joint: 'elbow', cue: 'Elbows stay under your wrists' },
  'row-one-arm': { joint: 'elbow', cue: 'Pull the elbow toward your hip' },
  'row-chest-supported': { joint: 'elbow', cue: 'Pull the elbows back, chest stays on the bench' },
  'curl-ez': { joint: 'elbow', cue: 'Elbows stay by your sides' },
  'curl-incline': { joint: 'elbow', cue: 'Elbow stays still under the shoulder' },
  dip: { joint: 'elbow', cue: 'Elbows point back, not out' },
  'skull-crusher': { joint: 'elbow', cue: 'Elbows point up and stay put' },
  'lateral-raise': { joint: null, cue: 'Soft elbows, lead with them to shoulder height' },
  'goblet-squat': { joint: 'knee', cue: 'Knees track over your toes' },
  'split-squat': { joint: 'knee', cue: 'Front knee tracks over the toes' },
  'split-stance': { joint: 'knee', cue: 'Front knee tracks over the toes' },
  rdl: { joint: 'hip', cue: 'Hips go back, back stays flat' },
  'rdl-single': { joint: 'hip', cue: 'Hips stay level, back stays flat' },
  'step-up': { joint: 'knee', cue: 'Knee tracks over the toes' },
  'reverse-lunge': { joint: 'knee', cue: 'Front knee stays over the ankle' },
  'leg-curl': { joint: 'knee', cue: 'Knee lines up with the pivot' },
  'leg-extension': { joint: 'knee', cue: 'Knee lines up with the pivot' },
  'calf-raise': { joint: 'ankle', cue: 'Full stretch at the bottom, pause at the top' },
  'knee-raise': { joint: 'hip', cue: 'No swinging; curl the hips up' },
  'leg-raise': { joint: 'hip', cue: 'No swinging; curl the hips up' },
  'floor-leg-raise': { joint: 'hip', cue: 'Lower back stays pressed into the floor' },
  'sit-stand': { joint: 'knee', cue: 'Knees track over your toes' },
  'glute-bridge': { joint: 'hip', cue: 'Stop when knees, hips and shoulders line up' },
  'dead-bug': { joint: 'hip', cue: 'Lower back stays pressed into the floor' },
  'tri-iso': { joint: 'elbow', cue: 'Elbow tucked in at 90°' },
  kickback: { joint: 'elbow', cue: 'Upper arm stays still by your side' },
  'oh-extension': { joint: 'elbow', cue: 'Elbows point up and stay put' },
  'forearm-rotation': { joint: null, cue: 'Elbows stay at your sides; only the forearm turns' },
}

const LIFT_FIRST = new Set<DemoKey>(['pullup', 'chinup', 'row-one-arm', 'row-chest-supported', 'curl-ez', 'curl-incline', 'step-up',
  'leg-curl', 'leg-extension', 'calf-raise', 'knee-raise', 'kickback', 'leg-raise', 'floor-leg-raise', 'lateral-raise', 'glute-bridge'])

export const tempoOf = (d: DemoKey): 'lift' | 'lower' | 'hold' => (d === 'tri-iso' ? 'hold' : LIFT_FIRST.has(d) ? 'lift' : 'lower')

export type Shade = 'work' | 'help' | 'rest'

/** Muscles that oppose each other: the opposite one is shown resting while its partner works. */
const OPPOSITE: Partial<Record<Muscle, Muscle>> = { biceps: 'triceps', triceps: 'biceps', quads: 'hamstrings', hamstrings: 'quads', chest: 'back', back: 'chest' }

/** Working, helping and resting muscles for an exercise. Rear delts show on the shoulder. */
export function shades(ex: Pick<Exercise, 'primary' | 'secondary'>): Partial<Record<Muscle, Shade>> {
  const out: Partial<Record<Muscle, Shade>> = {}
  const norm = (m: Muscle): Muscle => (m === 'reardelts' ? 'shoulders' : m)
  for (const m of ex.primary) out[norm(m)] = 'work'
  for (const m of ex.secondary) out[norm(m)] ??= 'help'
  for (const m of ex.primary) {
    const o = OPPOSITE[m]
    if (o && !out[o]) out[o] = 'rest'
  }
  return out
}

/** Leg and floor moves done with empty hands have no grip to show. */
const HANDS_FREE = new Set<DemoKey>(['sit-stand', 'glute-bridge', 'dead-bug', 'goblet-squat', 'split-stance', 'calf-raise'])
export const gripOf = (ex: Pick<Exercise, 'demo' | 'grip'> & { load?: Exercise['load'] }): Grip | null =>
  ex.grip ?? (ex.load === 'bodyweight' && HANDS_FREE.has(ex.demo) ? null : DEMO_GRIP[ex.demo])
export const watchOf = (ex: Pick<Exercise, 'demo' | 'watch'>): Watch => ex.watch ?? DEMO_WATCH[ex.demo]

export const GRIP_LABEL: Record<Grip, string> = { up: 'Palms up', down: 'Palms down', neutral: 'Thumbs up' }
