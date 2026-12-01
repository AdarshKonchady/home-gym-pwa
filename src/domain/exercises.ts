import type { Exercise } from './types'

const list: Exercise[] = [
  // ---- upper push
  { id: 'db-bench', name: 'Flat DB bench press', kind: 'compound', pattern: 'push', load: 'powerblock',
    primary: ['chest'], secondary: ['shoulders', 'triceps'], startLoad: 17.5, demo: 'bench-flat',
    cues: ['Shoulder blades pinned back', 'Elbows about 45° from your sides', 'Lower 3 s to mid-chest', 'Press up and slightly back'],
    swaps: ['incline-db-press', 'deficit-pushup'], requires: ['bench'] },
  { id: 'incline-db-press', name: 'Incline DB press', kind: 'compound', pattern: 'push', load: 'powerblock',
    primary: ['chest'], secondary: ['shoulders', 'triceps'], startLoad: 17.5, demo: 'bench-incline',
    cues: ['Bench at the 2nd–3rd notch', 'Forearms vertical', 'Lower to upper chest', 'Do not bounce'],
    swaps: ['db-bench', 'deficit-pushup'], requires: ['bench'] },
  { id: 'deficit-pushup', name: 'Deficit push-up (tower handles)', kind: 'compound', pattern: 'push', load: 'bodyweight-plus',
    primary: ['chest'], secondary: ['triceps', 'shoulders'], startLoad: 0, demo: 'pushup',
    cues: ['Body in one straight line', 'Chest below the handles', 'Elbows about 45°'],
    swaps: ['db-bench'], requires: ['tower'] },
  { id: 'db-shoulder-press', name: 'Seated DB shoulder press', kind: 'compound', pattern: 'push', load: 'powerblock',
    primary: ['shoulders'], secondary: ['triceps'], startLoad: 12.5, demo: 'ohp-seated',
    cues: ['Bench upright, back flat', 'Start at ear height', 'Press up without arching', 'Lower 3 s'],
    swaps: ['incline-db-press'], requires: ['bench'] },
  { id: 'dips', name: 'Dips', kind: 'compound', pattern: 'push', load: 'bodyweight-plus',
    primary: ['chest', 'triceps'], secondary: ['shoulders'], startLoad: 0, demo: 'dip',
    cues: ['Slight forward lean', 'Lower until shoulders are just below elbows', 'Lock out at the top'],
    swaps: ['skull-crusher'], requires: ['tower'] },
  // ---- upper pull
  { id: 'pullup', name: 'Pull-ups', kind: 'compound', pattern: 'pull', load: 'bodyweight-plus',
    primary: ['back'], secondary: ['biceps', 'reardelts', 'forearms'], startLoad: 0, demo: 'pullup',
    cues: ['Start from a dead hang', 'Drive elbows down to your ribs', 'Chin over the bar', 'Lower 3 s'],
    swaps: ['chinup', 'db-row', 'chest-supported-row'], requires: ['tower'] },
  { id: 'chinup', name: 'Chin-ups', kind: 'compound', pattern: 'pull', load: 'bodyweight-plus',
    primary: ['back', 'biceps'], secondary: ['forearms'], startLoad: 0, demo: 'chinup',
    cues: ['Palms facing you, shoulder width', 'Chest to the bar', 'Full hang at the bottom'],
    swaps: ['pullup', 'chest-supported-row', 'db-row'], requires: ['tower'] },
  { id: 'db-row', name: 'One-arm DB row', kind: 'compound', pattern: 'pull', load: 'powerblock', perSide: true,
    primary: ['back'], secondary: ['biceps', 'reardelts'], startLoad: 25, demo: 'row-one-arm',
    cues: ['Knee and hand on the bench', 'Pull the elbow to your hip', 'Pause 1 s at the top', 'Full stretch at the bottom'],
    swaps: ['chest-supported-row', 'bb-row'], requires: ['bench'] },
  { id: 'chest-supported-row', name: 'Chest-supported DB row', kind: 'compound', pattern: 'pull', load: 'powerblock',
    primary: ['back'], secondary: ['biceps', 'reardelts'], startLoad: 17.5, demo: 'row-chest-supported',
    cues: ['Chest on the incline bench', 'Squeeze shoulder blades together', 'Lower 3 s'],
    swaps: ['db-row'], requires: ['bench'] },
  // ---- arms + delts
  { id: 'ez-curl', name: 'EZ-bar curl', kind: 'isolation', pattern: 'arms', load: 'ezbar',
    primary: ['biceps'], secondary: ['forearms'], startLoad: 5, demo: 'curl-ez',
    cues: ['Elbows pinned to your sides', 'No swinging', 'Lower 3 s'],
    swaps: ['incline-curl', 'hammer-curl'] },
  { id: 'incline-curl', name: 'Incline DB curl', kind: 'isolation', pattern: 'arms', load: 'powerblock',
    primary: ['biceps'], secondary: [], startLoad: 10, demo: 'curl-incline',
    cues: ['Arms hang straight down', 'Curl without moving the elbows', 'Full stretch at the bottom'],
    swaps: ['ez-curl', 'hammer-curl'], requires: ['bench'] },
  { id: 'skull-crusher', name: 'EZ-bar skull crusher', kind: 'isolation', pattern: 'arms', load: 'ezbar',
    primary: ['triceps'], secondary: [], startLoad: 5, demo: 'skull-crusher',
    cues: ['Upper arms angled slightly back', 'Lower behind your head', 'Only the elbows move'],
    swaps: ['oh-tri-ext', 'close-grip-pushup'] },
  { id: 'lateral-raise', name: 'DB lateral raise', kind: 'isolation', pattern: 'raise', load: 'powerblock',
    primary: ['shoulders'], secondary: [], startLoad: 7.5, demo: 'lateral-raise',
    cues: ['Soft bend in the elbows, held the whole set', 'Lead with the elbows', 'Raise a little forward of your sides', 'Stop at shoulder height', 'Lower 3 s'],
    swaps: [] },
  { id: 'rear-delt-fly', name: 'Rear-delt DB fly', kind: 'isolation', pattern: 'raise', load: 'powerblock',
    primary: ['reardelts'], secondary: ['back'], startLoad: 7.5, demo: 'row-chest-supported', requires: ['bench'],
    cues: ['Chest on the incline bench', 'Arms out wide, slight elbow bend', 'Lead with the knuckles, not the hands', 'Lower 3 s'],
    swaps: ['chest-supported-row'] },
  { id: 'hammer-curl', name: 'Hammer curl', kind: 'isolation', pattern: 'arms', load: 'powerblock',
    primary: ['biceps', 'forearms'], secondary: [], startLoad: 12.5, demo: 'curl-ez',
    cues: ['Thumbs up the whole way', 'Elbows pinned to your sides', 'Lower 3 s'],
    swaps: ['incline-curl', 'ez-curl'], grip: 'neutral', watch: { joint: 'elbow', cue: 'Thumbs up, elbows pinned to your sides' } },
  // ---- lower
  { id: 'split-squat', name: 'Bulgarian split squat', kind: 'compound', pattern: 'lunge', load: 'powerblock', perSide: true,
    primary: ['quads', 'glutes'], secondary: [], startLoad: 15, demo: 'split-squat',
    cues: ['Back foot on the bench', 'Front shin close to vertical', 'Drop the back knee straight down'],
    swaps: ['reverse-lunge', 'step-up'], requires: ['bench'] },
  { id: 'db-rdl', name: 'DB Romanian deadlift', kind: 'compound', pattern: 'hinge', load: 'powerblock',
    primary: ['hamstrings', 'glutes'], secondary: ['back'], startLoad: 27.5, demo: 'rdl',
    cues: ['Soft knees', 'Push the hips back', 'DBs slide down your thighs', 'Flat back throughout'],
    swaps: ['sl-rdl', 'bb-hip-thrust'] },
  { id: 'goblet-squat', name: 'Paused DB goblet squat', kind: 'compound', pattern: 'squat', load: 'powerblock',
    primary: ['quads', 'glutes'], secondary: [], startLoad: 27.5, demo: 'goblet-squat',
    cues: ['DB held at the chest', 'Sit down between your heels', 'Pause 2 s at the bottom', 'Chest up'],
    swaps: ['split-squat', 'bb-squat'] },
  { id: 'leg-curl', name: 'Leg curl (bench attachment)', kind: 'isolation', pattern: 'legs', load: 'leg',
    primary: ['hamstrings'], secondary: [], startLoad: 5, demo: 'leg-curl',
    cues: ['Hips pressed into the pad', 'Curl heels to glutes', 'Lower 3 s'],
    swaps: ['sl-rdl'], requires: ['bench'] },
  { id: 'leg-extension', name: 'Leg extension (bench attachment)', kind: 'isolation', pattern: 'legs', load: 'leg',
    primary: ['quads'], secondary: [], startLoad: 5, demo: 'leg-extension',
    cues: ['Sit tall, hold the bench', 'Straighten fully, squeeze 1 s', 'Lower 3 s'],
    swaps: ['goblet-squat'], requires: ['bench'] },
  { id: 'step-up', name: 'DB step-up onto bench', kind: 'compound', pattern: 'lunge', load: 'powerblock', perSide: true,
    primary: ['quads', 'glutes'], secondary: [], startLoad: 15, demo: 'step-up',
    cues: ['Whole foot on the bench', 'Drive through the top heel', 'Step down slowly'],
    swaps: ['split-squat', 'reverse-lunge'], requires: ['bench'] },
  { id: 'sl-rdl', name: 'Single-leg DB RDL', kind: 'compound', pattern: 'hinge', load: 'powerblock', perSide: true,
    primary: ['hamstrings', 'glutes'], secondary: [], startLoad: 17.5, demo: 'rdl-single',
    cues: ['Hips square to the floor', 'Back leg in line with your body', 'Feel the hamstring stretch'],
    swaps: ['db-rdl'] },
  { id: 'reverse-lunge', name: 'DB reverse lunge', kind: 'compound', pattern: 'lunge', load: 'powerblock', perSide: true,
    primary: ['quads', 'glutes'], secondary: [], startLoad: 17.5, demo: 'reverse-lunge',
    cues: ['Step back long', 'Back knee just above the floor', 'Push through the front heel'],
    swaps: ['split-squat', 'step-up'] },
  { id: 'calf-raise', name: 'Standing DB calf raise', kind: 'isolation', pattern: 'calves', load: 'powerblock',
    primary: ['calves'], secondary: [], startLoad: 27.5, demo: 'calf-raise',
    cues: ['Balls of feet on a plate edge', 'Full stretch at the bottom', 'Pause 1 s at the top'],
    swaps: ['sl-calf-raise'] },
  { id: 'sl-calf-raise', name: 'Single-leg calf raise', kind: 'isolation', pattern: 'calves', load: 'powerblock', perSide: true,
    primary: ['calves'], secondary: [], startLoad: 17.5, demo: 'calf-raise',
    cues: ['Hold the tower for balance', 'Full range, slow lowering'],
    swaps: ['calf-raise'] },
  { id: 'knee-raise', name: "Captain's-chair knee raise", kind: 'isolation', pattern: 'core', load: 'bodyweight',
    primary: ['abs'], secondary: [], startLoad: 0, demo: 'knee-raise',
    cues: ['Back flat on the pad', 'Curl the pelvis up, not just the knees', 'Lower 3 s'],
    swaps: ['hanging-leg-raise'], requires: ['tower'] },
  { id: 'hanging-leg-raise', name: 'Hanging leg raise', kind: 'isolation', pattern: 'core', load: 'bodyweight',
    primary: ['abs'], secondary: [], startLoad: 0, demo: 'leg-raise',
    cues: ['No swinging', 'Raise legs to hip height or higher', 'Lower 3 s'],
    swaps: ['knee-raise'], requires: ['tower'] },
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
    primary: ['triceps'], secondary: [], startLoad: 12.5, demo: 'oh-extension',
    cues: ['Sit tall, both hands on one end of the DB', 'Elbows point up, close to your head', 'Lower behind your head 3 s', 'Straighten without arching'],
    swaps: ['skull-crusher'] },
  { id: 'forearm-rotation', name: 'Forearm rotation (one-end loaded handle)', kind: 'isolation', pattern: 'arms', load: 'handle',
    primary: ['forearms'], secondary: [], startLoad: 2.5, demo: 'forearm-rotation',
    cues: ['Elbows at your sides, bent 90°', 'Hold the empty end, weight sticking up', 'Rotate palm down, then palm up, slowly', 'Choke up on the handle to make it easier'],
    swaps: [] },
  // ---- barbell and squat-stand swaps (offered only when bar plus plates can match the dumbbell weight)
  { id: 'bb-row', name: 'Barbell bent-over row', kind: 'compound', pattern: 'pull', load: 'bar',
    primary: ['back'], secondary: ['biceps', 'reardelts'], startLoad: 10, demo: 'row-one-arm',
    cues: ['Hinge to about 45°, flat back', 'Pull the bar to your lower ribs', 'Lower 3 s'],
    swaps: ['db-row', 'chest-supported-row'], grip: 'down' },
  { id: 'bb-hip-thrust', name: 'Barbell hip thrust', kind: 'compound', pattern: 'hinge', load: 'bar',
    primary: ['glutes'], secondary: ['hamstrings'], startLoad: 10, demo: 'rdl', requires: ['bench'],
    cues: ['Upper back on the bench, bar over the hips', 'Drive through the heels', 'Squeeze 1 s at the top'],
    swaps: ['db-rdl', 'sl-rdl'] },
  { id: 'bb-squat', name: 'Barbell back squat', kind: 'compound', pattern: 'squat', load: 'bar',
    primary: ['quads', 'glutes'], secondary: [], startLoad: 10, demo: 'goblet-squat', requires: ['stands'],
    cues: ['Bar on the upper back', 'Sit down between your heels', 'Knees track over the toes'],
    swaps: ['goblet-squat', 'split-squat'], grip: 'down' },
  // ---- forearms and fast triceps work (triceps care)
  { id: 'wrist-curl', name: 'Wrist curl', kind: 'isolation', pattern: 'arms', load: 'powerblock',
    primary: ['forearms'], secondary: [], startLoad: 10, demo: 'forearm-rotation',
    cues: ['Forearms on your thighs, palms up', 'Let the DB roll to your fingers', 'Curl the wrist up, lower 3 s'],
    swaps: ['reverse-wrist-curl'] },
  { id: 'reverse-wrist-curl', name: 'Reverse wrist curl', kind: 'isolation', pattern: 'arms', load: 'powerblock',
    primary: ['forearms'], secondary: [], startLoad: 7.5, demo: 'forearm-rotation',
    cues: ['Forearms on your thighs, palms down', 'Lift the back of the hand', 'Lower 3 s'],
    swaps: ['wrist-curl'] },
  { id: 'fast-tri-ext', name: 'Fast light kickback', kind: 'isolation', pattern: 'arms', load: 'powerblock', perSide: true, fast: true,
    primary: ['triceps'], secondary: [], startLoad: 5, demo: 'kickback',
    cues: ['Light weight only', 'Straighten fast, like a rollover snap', 'Stop each rep just short of a hard lockout', 'Lower under control'],
    swaps: ['db-kickback'] },
  { id: 'wrist-circles', name: 'Wrist circles', kind: 'isolation', pattern: 'arms', load: 'bodyweight', hold: true,
    primary: ['forearms'], secondary: [], startLoad: 0, demo: 'forearm-rotation',
    cues: ['Arms out in front, fists loose', 'Circle both wrists slowly', 'Half the time each way'],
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
