import type { LoadType } from '@/domain/workout'

export interface Exercise {
  id: string
  name: string
  kind: 'gym' | 'calisthenics'
  primary: string
  muscles: string[]
  equipment: 'barbell' | 'dumbbell' | 'machine' | 'cable' | 'bodyweight' | 'bar' | 'rings' | 'bench'
  defaultLoad: LoadType
  lowerBody: boolean
  substitutions: string[]
  /** Short form cues. Video demonstrations are planned (see roadmap). */
  cues: string[]
}

const ex = (e: Exercise) => e

export const EXERCISES: Exercise[] = [
  ex({ id: 'bench-press', name: 'Barbell bench press', kind: 'gym', primary: 'Chest', muscles: ['Chest', 'Triceps', 'Front delts'], equipment: 'barbell', defaultLoad: 'weighted', lowerBody: false, substitutions: ['db-bench-press', 'push-up', 'machine-chest-press'], cues: ['Shoulder blades pinched and down', 'Bar to lower chest', 'Feet planted, slight arch'] }),
  ex({ id: 'db-bench-press', name: 'Dumbbell bench press', kind: 'gym', primary: 'Chest', muscles: ['Chest', 'Triceps'], equipment: 'dumbbell', defaultLoad: 'weighted', lowerBody: false, substitutions: ['bench-press', 'push-up'], cues: ['Elbows ~45°', 'Full stretch at the bottom'] }),
  ex({ id: 'incline-db-press', name: 'Incline dumbbell press', kind: 'gym', primary: 'Upper chest', muscles: ['Upper chest', 'Front delts'], equipment: 'dumbbell', defaultLoad: 'weighted', lowerBody: false, substitutions: ['pike-push-up', 'db-bench-press'], cues: ['Bench at 30°', 'Control the descent'] }),
  ex({ id: 'machine-chest-press', name: 'Machine chest press', kind: 'gym', primary: 'Chest', muscles: ['Chest', 'Triceps'], equipment: 'machine', defaultLoad: 'weighted', lowerBody: false, substitutions: ['bench-press', 'db-bench-press'], cues: ['Handles at mid-chest', 'Do not lock out hard'] }),
  ex({ id: 'ohp', name: 'Overhead press', kind: 'gym', primary: 'Shoulders', muscles: ['Front delts', 'Triceps'], equipment: 'barbell', defaultLoad: 'weighted', lowerBody: false, substitutions: ['db-shoulder-press', 'pike-push-up'], cues: ['Glutes tight', 'Head through at lockout'] }),
  ex({ id: 'db-shoulder-press', name: 'Dumbbell shoulder press', kind: 'gym', primary: 'Shoulders', muscles: ['Front delts', 'Triceps'], equipment: 'dumbbell', defaultLoad: 'weighted', lowerBody: false, substitutions: ['ohp', 'pike-push-up'], cues: ['Neutral spine', 'Press slightly in front of the head'] }),
  ex({ id: 'lateral-raise', name: 'Lateral raise', kind: 'gym', primary: 'Side delts', muscles: ['Side delts'], equipment: 'dumbbell', defaultLoad: 'weighted', lowerBody: false, substitutions: ['cable-lateral-raise'], cues: ['Lead with elbows', 'Stop at shoulder height'] }),
  ex({ id: 'cable-lateral-raise', name: 'Cable lateral raise', kind: 'gym', primary: 'Side delts', muscles: ['Side delts'], equipment: 'cable', defaultLoad: 'weighted', lowerBody: false, substitutions: ['lateral-raise'], cues: ['Constant tension', 'Slow eccentric'] }),
  ex({ id: 'triceps-pushdown', name: 'Triceps pushdown', kind: 'gym', primary: 'Triceps', muscles: ['Triceps'], equipment: 'cable', defaultLoad: 'weighted', lowerBody: false, substitutions: ['dip', 'close-grip-push-up'], cues: ['Elbows pinned', 'Full lockout'] }),
  ex({ id: 'deadlift', name: 'Conventional deadlift', kind: 'gym', primary: 'Posterior chain', muscles: ['Hamstrings', 'Glutes', 'Back'], equipment: 'barbell', defaultLoad: 'weighted', lowerBody: true, substitutions: ['rdl', 'db-rdl'], cues: ['Bar over mid-foot', 'Brace before the pull', 'Push the floor away'] }),
  ex({ id: 'barbell-row', name: 'Barbell row', kind: 'gym', primary: 'Back', muscles: ['Lats', 'Upper back', 'Biceps'], equipment: 'barbell', defaultLoad: 'weighted', lowerBody: false, substitutions: ['db-row', 'inverted-row', 'cable-row'], cues: ['Hinge to ~45°', 'Pull to lower ribs'] }),
  ex({ id: 'db-row', name: 'One-arm dumbbell row', kind: 'gym', primary: 'Back', muscles: ['Lats', 'Upper back'], equipment: 'dumbbell', defaultLoad: 'weighted', lowerBody: false, substitutions: ['barbell-row', 'inverted-row'], cues: ['Flat back', 'Elbow toward hip'] }),
  ex({ id: 'cable-row', name: 'Seated cable row', kind: 'gym', primary: 'Back', muscles: ['Upper back', 'Lats'], equipment: 'cable', defaultLoad: 'weighted', lowerBody: false, substitutions: ['db-row', 'inverted-row'], cues: ['Chest tall', 'Squeeze shoulder blades'] }),
  ex({ id: 'lat-pulldown', name: 'Lat pulldown', kind: 'gym', primary: 'Lats', muscles: ['Lats', 'Biceps'], equipment: 'cable', defaultLoad: 'weighted', lowerBody: false, substitutions: ['pull-up', 'assisted-pull-up'], cues: ['Pull to upper chest', 'Do not lean back excessively'] }),
  ex({ id: 'biceps-curl', name: 'Dumbbell biceps curl', kind: 'gym', primary: 'Biceps', muscles: ['Biceps'], equipment: 'dumbbell', defaultLoad: 'weighted', lowerBody: false, substitutions: ['chin-up'], cues: ['Elbows still', 'Full range'] }),
  ex({ id: 'squat', name: 'Barbell back squat', kind: 'gym', primary: 'Quads', muscles: ['Quads', 'Glutes', 'Adductors'], equipment: 'barbell', defaultLoad: 'weighted', lowerBody: true, substitutions: ['goblet-squat', 'leg-press', 'bodyweight-squat'], cues: ['Brace', 'Knees track over toes', 'Hit depth you control'] }),
  ex({ id: 'goblet-squat', name: 'Goblet squat', kind: 'gym', primary: 'Quads', muscles: ['Quads', 'Glutes'], equipment: 'dumbbell', defaultLoad: 'weighted', lowerBody: true, substitutions: ['squat', 'bodyweight-squat'], cues: ['Elbows inside knees', 'Upright torso'] }),
  ex({ id: 'leg-press', name: 'Leg press', kind: 'gym', primary: 'Quads', muscles: ['Quads', 'Glutes'], equipment: 'machine', defaultLoad: 'weighted', lowerBody: true, substitutions: ['squat', 'goblet-squat'], cues: ['Lower back stays on the pad', 'Controlled depth'] }),
  ex({ id: 'rdl', name: 'Romanian deadlift', kind: 'gym', primary: 'Hamstrings', muscles: ['Hamstrings', 'Glutes'], equipment: 'barbell', defaultLoad: 'weighted', lowerBody: true, substitutions: ['db-rdl', 'deadlift'], cues: ['Soft knees', 'Hips back, bar close'] }),
  ex({ id: 'db-rdl', name: 'Dumbbell Romanian deadlift', kind: 'gym', primary: 'Hamstrings', muscles: ['Hamstrings', 'Glutes'], equipment: 'dumbbell', defaultLoad: 'weighted', lowerBody: true, substitutions: ['rdl'], cues: ['Neutral spine', 'Feel the stretch'] }),
  ex({ id: 'calf-raise', name: 'Standing calf raise', kind: 'gym', primary: 'Calves', muscles: ['Calves'], equipment: 'machine', defaultLoad: 'weighted', lowerBody: true, substitutions: [], cues: ['Pause at the bottom', 'Full stretch'] }),
  // Calisthenics
  ex({ id: 'push-up', name: 'Push-up', kind: 'calisthenics', primary: 'Chest', muscles: ['Chest', 'Triceps', 'Core'], equipment: 'bodyweight', defaultLoad: 'bodyweight', lowerBody: false, substitutions: ['bench-press', 'incline-push-up'], cues: ['Body in one line', 'Chest to fist height'] }),
  ex({ id: 'incline-push-up', name: 'Incline push-up', kind: 'calisthenics', primary: 'Chest', muscles: ['Chest', 'Triceps'], equipment: 'bench', defaultLoad: 'bodyweight', lowerBody: false, substitutions: ['push-up'], cues: ['Regression for push-ups'] }),
  ex({ id: 'close-grip-push-up', name: 'Diamond push-up', kind: 'calisthenics', primary: 'Triceps', muscles: ['Triceps', 'Chest'], equipment: 'bodyweight', defaultLoad: 'bodyweight', lowerBody: false, substitutions: ['triceps-pushdown'], cues: ['Hands under chest', 'Elbows back'] }),
  ex({ id: 'pike-push-up', name: 'Pike push-up', kind: 'calisthenics', primary: 'Shoulders', muscles: ['Front delts', 'Triceps'], equipment: 'bodyweight', defaultLoad: 'bodyweight', lowerBody: false, substitutions: ['ohp'], cues: ['Hips high', 'Head forward of hands'] }),
  ex({ id: 'pull-up', name: 'Pull-up', kind: 'calisthenics', primary: 'Lats', muscles: ['Lats', 'Biceps', 'Upper back'], equipment: 'bar', defaultLoad: 'bodyweight', lowerBody: false, substitutions: ['lat-pulldown', 'assisted-pull-up'], cues: ['Dead hang start', 'Chin over the bar'] }),
  ex({ id: 'assisted-pull-up', name: 'Band-assisted pull-up', kind: 'calisthenics', primary: 'Lats', muscles: ['Lats', 'Biceps'], equipment: 'bar', defaultLoad: 'assisted', lowerBody: false, substitutions: ['pull-up', 'lat-pulldown'], cues: ['Log assistance in kg', 'Reduce band over time'] }),
  ex({ id: 'chin-up', name: 'Chin-up', kind: 'calisthenics', primary: 'Biceps', muscles: ['Lats', 'Biceps'], equipment: 'bar', defaultLoad: 'bodyweight', lowerBody: false, substitutions: ['pull-up', 'biceps-curl'], cues: ['Palms toward you'] }),
  ex({ id: 'inverted-row', name: 'Inverted row', kind: 'calisthenics', primary: 'Upper back', muscles: ['Upper back', 'Lats'], equipment: 'bar', defaultLoad: 'bodyweight', lowerBody: false, substitutions: ['barbell-row', 'db-row'], cues: ['Rigid plank', 'Chest to bar'] }),
  ex({ id: 'dip', name: 'Parallel bar dip', kind: 'calisthenics', primary: 'Triceps', muscles: ['Triceps', 'Chest'], equipment: 'bar', defaultLoad: 'bodyweight', lowerBody: false, substitutions: ['close-grip-push-up', 'triceps-pushdown'], cues: ['Shoulders down', 'Elbows to ~90°'] }),
  ex({ id: 'muscle-up', name: 'Muscle-up', kind: 'calisthenics', primary: 'Full upper body', muscles: ['Lats', 'Chest', 'Triceps'], equipment: 'bar', defaultLoad: 'bodyweight', lowerBody: false, substitutions: ['pull-up', 'dip'], cues: ['Explosive pull to the chest', 'Fast transition'] }),
  ex({ id: 'bodyweight-squat', name: 'Bodyweight squat', kind: 'calisthenics', primary: 'Quads', muscles: ['Quads', 'Glutes'], equipment: 'bodyweight', defaultLoad: 'bodyweight', lowerBody: true, substitutions: ['squat', 'goblet-squat', 'pistol-squat'], cues: ['Full depth', 'Heels down'] }),
  ex({ id: 'pistol-squat', name: 'Pistol squat', kind: 'calisthenics', primary: 'Quads', muscles: ['Quads', 'Glutes', 'Balance'], equipment: 'bodyweight', defaultLoad: 'bodyweight', lowerBody: true, substitutions: ['bodyweight-squat'], cues: ['Use a box to regress', 'Arms forward for balance'] }),
  ex({ id: 'plank', name: 'Plank', kind: 'calisthenics', primary: 'Core', muscles: ['Core'], equipment: 'bodyweight', defaultLoad: 'timed', lowerBody: false, substitutions: [], cues: ['Squeeze glutes', 'Ribs down'] }),
  ex({ id: 'l-sit', name: 'L-sit', kind: 'calisthenics', primary: 'Core', muscles: ['Core', 'Hip flexors', 'Triceps'], equipment: 'bar', defaultLoad: 'timed', lowerBody: false, substitutions: ['plank'], cues: ['Depress shoulders', 'Legs straight, toes pointed'] }),
  ex({ id: 'handstand', name: 'Wall handstand hold', kind: 'calisthenics', primary: 'Shoulders', muscles: ['Shoulders', 'Core'], equipment: 'bodyweight', defaultLoad: 'timed', lowerBody: false, substitutions: ['pike-push-up'], cues: ['Push tall through shoulders', 'Stack hips over hands'] }),
]

export const EXERCISE_BY_ID = Object.fromEntries(EXERCISES.map((e) => [e.id, e])) as Record<string, Exercise>

export interface RoutineTemplate {
  id: string
  name: string
  split: 'ppl' | 'upper_lower' | 'full_body' | 'bro' | 'calisthenics' | 'custom'
  days: { name: string; exercises: string[] }[]
  custom?: boolean
  updatedAt?: string
}

export const ROUTINE_TEMPLATES: RoutineTemplate[] = [
  { id: 'ppl', name: 'Push / Pull / Legs', split: 'ppl', days: [
    { name: 'Push', exercises: ['bench-press', 'incline-db-press', 'ohp', 'lateral-raise', 'triceps-pushdown'] },
    { name: 'Pull', exercises: ['deadlift', 'pull-up', 'barbell-row', 'lat-pulldown', 'biceps-curl'] },
    { name: 'Legs', exercises: ['squat', 'rdl', 'leg-press', 'calf-raise'] },
  ] },
  { id: 'upper-lower', name: 'Upper / Lower', split: 'upper_lower', days: [
    { name: 'Upper', exercises: ['bench-press', 'barbell-row', 'db-shoulder-press', 'lat-pulldown', 'biceps-curl', 'triceps-pushdown'] },
    { name: 'Lower', exercises: ['squat', 'rdl', 'leg-press', 'calf-raise'] },
  ] },
  { id: 'full-body', name: 'Full Body', split: 'full_body', days: [
    { name: 'Full Body A', exercises: ['squat', 'bench-press', 'barbell-row', 'lateral-raise'] },
    { name: 'Full Body B', exercises: ['deadlift', 'ohp', 'pull-up', 'goblet-squat'] },
  ] },
  { id: 'bro', name: 'Bro Split', split: 'bro', days: [
    { name: 'Chest', exercises: ['bench-press', 'incline-db-press', 'machine-chest-press'] },
    { name: 'Back', exercises: ['deadlift', 'barbell-row', 'lat-pulldown', 'cable-row'] },
    { name: 'Shoulders', exercises: ['ohp', 'lateral-raise', 'cable-lateral-raise'] },
    { name: 'Arms', exercises: ['biceps-curl', 'triceps-pushdown', 'chin-up', 'dip'] },
    { name: 'Legs', exercises: ['squat', 'leg-press', 'rdl', 'calf-raise'] },
  ] },
  { id: 'cali-basics', name: 'Calisthenics Foundations', split: 'calisthenics', days: [
    { name: 'Cali Push', exercises: ['push-up', 'dip', 'pike-push-up', 'handstand'] },
    { name: 'Cali Pull', exercises: ['pull-up', 'chin-up', 'inverted-row', 'l-sit'] },
    { name: 'Cali Legs & Core', exercises: ['bodyweight-squat', 'pistol-squat', 'plank'] },
  ] },
]

/** Skills tracked on the calisthenics progression board. */
export const CALI_SKILLS = ['push-up', 'pull-up', 'dip', 'bodyweight-squat', 'plank', 'handstand', 'l-sit', 'muscle-up']
