import { addDays, applyOp, emptyDocs, localDate, type Docs, type Food } from './model'

/** Everyday foods to start from. Numbers are typical values, so they're marked as estimates. */
export const STARTER_FOODS: Food[] = [
  { id: 'eggs', name: 'Egg', unit: '1 large', kcal: 70, protein: 6, est: true },
  { id: 'kefir', name: 'Plain kefir', unit: '1 cup', kcal: 130, protein: 9, est: true },
  { id: 'almonds', name: 'Almonds', unit: 'handful (23)', kcal: 165, protein: 6, est: true },
  { id: 'banana', name: 'Banana', unit: '1 medium', kcal: 105, protein: 1, est: true },
  { id: 'toast', name: 'Toast', unit: '1 slice', kcal: 80, protein: 3, est: true },
  { id: 'rice', name: 'Cooked rice', unit: '1 cup', kcal: 205, protein: 4, est: true },
  { id: 'dal', name: 'Dal', unit: '1 cup', kcal: 200, protein: 12, est: true },
  { id: 'chicken', name: 'Cooked chicken breast', unit: '4 oz', kcal: 185, protein: 35, est: true },
]

/** Made-up data for trying the app before it is set up. */
export function demoDocs(today = localDate()): Docs {
  let d: Docs = { ...emptyDocs(), foods: STARTER_FOODS, profile: { kcal: 2400, proteinMin: 100, proteinMax: 130, weightGoal: 72, goals: ['Sample goal: get stronger', 'Sample goal: sleep 8 hours'] },
    medical: { vitamins: [{ id: 'multi', name: 'Sample multivitamin', dose: '1 tablet with food' }, { id: 'vit-d', name: 'Sample vitamin D', dose: '1,000 IU' }],
      meds: [], conditions: [], due: [{ id: 'due1', text: 'Sample: yearly blood test', by: addDays(today, 40) }], questions: [{ id: 'q1', text: 'Sample question for your doctor' }],
      labs: [{ id: 'l1', date: addDays(today, -120), test: 'Vitamin D (sample)', value: 18, unit: 'ng/mL', low: 30, high: 100 }, { id: 'l2', date: addDays(today, -20), test: 'Vitamin D (sample)', value: 34, unit: 'ng/mL', low: 30, high: 100 }] },
    reports: [{ id: 'r1', date: addDays(today, -2), title: 'Sample weekly report', summary: 'This is where the weekly summary shows up.', points: ['Protein reached the target on 4 of 7 days.', 'Two workouts done, one missed.'], next: ['Add an egg at breakfast on workout days.'] }] }
  const plan = [[2, 1, 2, 0, 2, 1, 1, 1], [3, 1, 1, 1, 1, 2, 1, 2], [2, 0, 1, 1, 2, 1, 2, 1], [3, 1, 1, 0, 2, 2, 1, 2], [2, 1, 0, 1, 1, 1, 1, 1], [3, 1, 2, 1, 2, 2, 1, 2]]
  plan.forEach((counts, i) => {
    const date = addDays(today, i - 6)
    STARTER_FOODS.forEach((f, j) => { for (let n = 0; n < counts[j]; n++) d = applyOp(d, { type: 'meal.add', date, meal: { id: `${j}-${n}`, at: `${String(8 + j).padStart(2, '0')}:0${n}`, name: f.name, kcal: f.kcal, protein: f.protein, est: true } }) })
    d = applyOp(d, { type: 'tick', date, id: 'multi', on: i !== 2 })
    if (i % 2 === 0) d = applyOp(d, { type: 'weight', date, kg: 70 + i * 0.1 })
  })
  for (const [i, f] of [STARTER_FOODS[0], STARTER_FOODS[0], STARTER_FOODS[1]].entries()) d = applyOp(d, { type: 'meal.add', date: today, meal: { id: `t${i}`, at: '08:30', name: f.name, kcal: f.kcal, protein: f.protein, est: true } })
  return d
}
