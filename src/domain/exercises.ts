import type { Exercise } from './types'

const list: Exercise[] = [
  // ---- upper push
  { id: 'db-bench', name: 'Flat DB bench press', kind: 'compound', pattern: 'push', load: 'powerblock',
    primary: ['chest'], secondary: ['shoulders', 'triceps'], startLoad: 30, demo: 'bench-flat',
    cues: ['Shoulder blades pinned back', 'Elbows about 45° from your sides', 'Lower 3 s to mid-chest', 'Press up and slightly back'],
    swaps: ['incline-db-press', 'deficit-pushup'] },
  { id: 'incline-db-press', name: 'Incline DB press', kind: 'compound', pattern: 'push', load: 'powerblock',
    primary: ['chest'], secondary: ['shoulders', 'triceps'], startLoad: 25, demo: 'bench-incline',
    cues: ['Bench at the 2nd–3rd notch', 'Forearms vertical', 'Lower to upper chest', 'Do not bounce'],
    swaps: ['db-bench', 'deficit-pushup'] },
  { id: 'deficit-pushup', name: 'Deficit push-up (tower handles)', kind: 'compound', pattern: 'push', load: 'bodyweight',
    primary: ['chest'], secondary: ['triceps', 'shoulders'], startLoad: 0, demo: 'pushup',
    cues: ['Body in one straight line', 'Chest below the handles', 'Elbows about 45°'],
    swaps: ['db-bench'] },
  { id: 'db-shoulder-press', name: 'Seated DB shoulder press', kind: 'compound', pattern: 'push', load: 'powerblock',
    primary: ['shoulders'], secondary: ['triceps'], startLoad: 20, demo: 'ohp-seated',
    cues: ['Bench upright, back flat', 'Start at ear height', 'Press up without arching', 'Lower 3 s'],
    swaps: ['incline-db-press'] },
  { id: 'dips', name: 'Dips', kind: 'compound', pattern: 'push', load: 'bodyweight',
    primary: ['chest', 'triceps'], secondary: ['shoulders'], startLoad: 0, demo: 'dip',
    cues: ['Slight forward lean', 'Lower until shoulders are just below elbows', 'Lock out at the top'],
    swaps: ['skull-crusher'] },
  // ---- upper pull
  { id: 'pullup', name: 'Pull-ups', kind: 'compound', pattern: 'pull', load: 'bodyweight',
    primary: ['back'], secondary: ['biceps'], startLoad: 0, demo: 'pullup',
    cues: ['Start from a dead hang', 'Drive elbows down to your ribs', 'Chin over the bar', 'Lower 3 s'],
    swaps: ['chinup', 'db-row'] },
  { id: 'chinup', name: 'Chin-ups', kind: 'compound', pattern: 'pull', load: 'bodyweight',
    primary: ['back', 'biceps'], secondary: [], startLoad: 0, demo: 'chinup',
    cues: ['Palms facing you, shoulder width', 'Chest to the bar', 'Full hang at the bottom'],
    swaps: ['pullup', 'chest-supported-row'] },
  { id: 'db-row', name: 'One-arm DB row', kind: 'compound', pattern: 'pull', load: 'powerblock', perSide: true,
    primary: ['back'], secondary: ['biceps'], startLoad: 35, demo: 'row-one-arm',
    cues: ['Knee and hand on the bench', 'Pull the elbow to your hip', 'Pause 1 s at the top', 'Full stretch at the bottom'],
    swaps: ['chest-supported-row'] },
  { id: 'chest-supported-row', name: 'Chest-supported DB row', kind: 'compound', pattern: 'pull', load: 'powerblock',
    primary: ['back'], secondary: ['biceps', 'shoulders'], startLoad: 25, demo: 'row-chest-supported',
    cues: ['Chest on the incline bench', 'Squeeze shoulder blades together', 'Lower 3 s'],
    swaps: ['db-row'] },
  // ---- arms + delts
  { id: 'ez-curl', name: 'EZ-bar curl', kind: 'isolation', pattern: 'arms', load: 'ezbar',
    primary: ['biceps'], secondary: [], startLoad: 5, demo: 'curl-ez',
    cues: ['Elbows pinned to your sides', 'No swinging', 'Lower 3 s'],
    swaps: ['incline-curl'] },
  { id: 'incline-curl', name: 'Incline DB curl', kind: 'isolation', pattern: 'arms', load: 'powerblock',
    primary: ['biceps'], secondary: [], startLoad: 15, demo: 'curl-incline',
    cues: ['Arms hang straight down', 'Curl without moving the elbows', 'Full stretch at the bottom'],
    swaps: ['ez-curl'] },
  { id: 'skull-crusher', name: 'EZ-bar skull crusher', kind: 'isolation', pattern: 'arms', load: 'ezbar',
    primary: ['triceps'], secondary: [], startLoad: 5, demo: 'skull-crusher',
    cues: ['Upper arms angled slightly back', 'Lower behind your head', 'Only the elbows move'],
    swaps: ['dips'] },
  { id: 'lateral-raise', name: 'DB lateral raise', kind: 'isolation', pattern: 'raise', load: 'powerblock',
    primary: ['shoulders'], secondary: [], startLoad: 10, demo: 'lateral-raise',
    cues: ['Slight bend in the elbows', 'Lead with the elbows', 'Stop at shoulder height', 'Lower 3 s'],
    swaps: [] },
  // ---- lower
  { id: 'split-squat', name: 'Bulgarian split squat', kind: 'compound', pattern: 'lunge', load: 'powerblock', perSide: true,
    primary: ['quads', 'glutes'], secondary: [], startLoad: 20, demo: 'split-squat',
    cues: ['Back foot on the bench', 'Front shin close to vertical', 'Drop the back knee straight down'],
    swaps: ['reverse-lunge', 'step-up'] },
  { id: 'db-rdl', name: 'DB Romanian deadlift', kind: 'compound', pattern: 'hinge', load: 'powerblock',
    primary: ['hamstrings', 'glutes'], secondary: ['back'], startLoad: 35, demo: 'rdl',
    cues: ['Soft knees', 'Push the hips back', 'DBs slide down your thighs', 'Flat back throughout'],
    swaps: ['sl-rdl'] },
  { id: 'goblet-squat', name: 'Paused DB goblet squat', kind: 'compound', pattern: 'squat', load: 'powerblock',
    primary: ['quads', 'glutes'], secondary: [], startLoad: 35, demo: 'goblet-squat',
    cues: ['DB held at the chest', 'Sit down between your heels', 'Pause 2 s at the bottom', 'Chest up'],
    swaps: ['split-squat'] },
  { id: 'leg-curl', name: 'Leg curl (bench attachment)', kind: 'isolation', pattern: 'legs', load: 'leg',
    primary: ['hamstrings'], secondary: [], startLoad: 5, demo: 'leg-curl',
    cues: ['Hips pressed into the pad', 'Curl heels to glutes', 'Lower 3 s'],
    swaps: ['sl-rdl'] },
  { id: 'leg-extension', name: 'Leg extension (bench attachment)', kind: 'isolation', pattern: 'legs', load: 'leg',
    primary: ['quads'], secondary: [], startLoad: 5, demo: 'leg-extension',
    cues: ['Sit tall, hold the bench', 'Straighten fully, squeeze 1 s', 'Lower 3 s'],
    swaps: ['goblet-squat'] },
  { id: 'step-up', name: 'DB step-up onto bench', kind: 'compound', pattern: 'lunge', load: 'powerblock', perSide: true,
    primary: ['quads', 'glutes'], secondary: [], startLoad: 20, demo: 'step-up',
    cues: ['Whole foot on the bench', 'Drive through the top heel', 'Step down slowly'],
    swaps: ['split-squat', 'reverse-lunge'] },
  { id: 'sl-rdl', name: 'Single-leg DB RDL', kind: 'compound', pattern: 'hinge', load: 'powerblock', perSide: true,
    primary: ['hamstrings', 'glutes'], secondary: [], startLoad: 25, demo: 'rdl-single',
    cues: ['Hips square to the floor', 'Back leg in line with your body', 'Feel the hamstring stretch'],
    swaps: ['db-rdl'] },
  { id: 'reverse-lunge', name: 'DB reverse lunge', kind: 'compound', pattern: 'lunge', load: 'powerblock', perSide: true,
    primary: ['quads', 'glutes'], secondary: [], startLoad: 25, demo: 'reverse-lunge',
    cues: ['Step back long', 'Back knee just above the floor', 'Push through the front heel'],
    swaps: ['split-squat', 'step-up'] },
  { id: 'calf-raise', name: 'Standing DB calf raise', kind: 'isolation', pattern: 'calves', load: 'powerblock',
    primary: ['calves'], secondary: [], startLoad: 40, demo: 'calf-raise',
    cues: ['Balls of feet on a plate edge', 'Full stretch at the bottom', 'Pause 1 s at the top'],
    swaps: ['sl-calf-raise'] },
  { id: 'sl-calf-raise', name: 'Single-leg calf raise', kind: 'isolation', pattern: 'calves', load: 'powerblock', perSide: true,
    primary: ['calves'], secondary: [], startLoad: 20, demo: 'calf-raise',
    cues: ['Hold the tower for balance', 'Full range, slow lowering'],
    swaps: ['calf-raise'] },
  { id: 'knee-raise', name: "Captain's-chair knee raise", kind: 'isolation', pattern: 'core', load: 'bodyweight',
    primary: ['abs'], secondary: [], startLoad: 0, demo: 'knee-raise',
    cues: ['Back flat on the pad', 'Curl the pelvis up, not just the knees', 'Lower 3 s'],
    swaps: ['hanging-leg-raise'] },
  { id: 'hanging-leg-raise', name: 'Hanging leg raise', kind: 'isolation', pattern: 'core', load: 'bodyweight',
    primary: ['abs'], secondary: [], startLoad: 0, demo: 'leg-raise',
    cues: ['No swinging', 'Raise legs to hip height or higher', 'Lower 3 s'],
    swaps: ['knee-raise'] },
  // ---- triceps care (lateral-head overuse from foosball rollovers)
  { id: 'tri-iso-hold', name: 'Isometric triceps press-down hold', kind: 'isolation', pattern: 'arms', load: 'bodyweight', hold: true,
    primary: ['triceps'], secondary: [], startLoad: 0, demo: 'tri-iso',
    cues: ['Heel of the hand on a tower handle (or bench edge), arm three-quarters straight', 'Press down at about 70% effort', 'Breathe, keep the shoulder down', 'Discomfort up to 3/10 is fine'],
    swaps: ['db-kickback'] },
  { id: 'db-kickback', name: 'Slow DB kickback', kind: 'isolation', pattern: 'arms', load: 'powerblock', perSide: true,
    primary: ['triceps'], secondary: [], startLoad: 7.5, demo: 'kickback',
    cues: ['Hinge forward, upper arm against your side', 'Straighten the elbow, squeeze 1 s', 'Lower 3 s', 'Only the forearm moves'],
    swaps: ['oh-tri-ext'] },
  { id: 'close-grip-pushup', name: 'Close-grip push-up (tower handles)', kind: 'compound', pattern: 'push', load: 'bodyweight',
    primary: ['triceps', 'chest'], secondary: ['shoulders'], startLoad: 0, demo: 'pushup',
    cues: ['Hands shoulder-width on the handles', 'Elbows brush your ribs', 'Lower 3 s', 'Body in one straight line'],
    swaps: ['dips'] },
  { id: 'oh-tri-ext', name: 'Overhead DB triceps extension', kind: 'isolation', pattern: 'arms', load: 'powerblock',
    primary: ['triceps'], secondary: [], startLoad: 15, demo: 'oh-extension',
    cues: ['Sit tall, both hands on one end of the DB', 'Elbows point up, close to your head', 'Lower behind your head 3 s', 'Straighten without arching'],
    swaps: ['skull-crusher'] },
  { id: 'forearm-rotation', name: 'Forearm rotation (one-end loaded handle)', kind: 'isolation', pattern: 'arms', load: 'handle',
    primary: ['biceps'], secondary: [], startLoad: 2.5, demo: 'forearm-rotation',
    cues: ['Elbows at your sides, bent 90°', 'Hold the empty end, weight sticking up (one handle per hand)', 'Rotate palm down, then palm up, slowly', 'Choke up on the handle to make it easier'],
    swaps: [] },
]

export const BUILT_IN_EXERCISES: readonly Exercise[] = list

export const EXERCISES: Record<string, Exercise> = Object.fromEntries(list.map((e) => [e.id, e]))

export const ALL_EXERCISES: Exercise[] = [...list]

/** Replace the set of user-made exercises (ids start with `custom-`). */
export function registerCustomExercises(custom: Exercise[]) {
  for (const id of Object.keys(EXERCISES)) if (id.startsWith('custom-')) delete EXERCISES[id]
  ALL_EXERCISES.length = 0
  ALL_EXERCISES.push(...list)
  for (const e of custom) {
    EXERCISES[e.id] = e
    ALL_EXERCISES.push(e)
  }
}

export function hasExercise(id: string): boolean {
  return id in EXERCISES
}

export function exercise(id: string): Exercise {
  const e = EXERCISES[id]
  if (!e) throw new Error(`Unknown exercise ${id}`)
  return e
}
