import { useEffect, useState } from 'react'
import { STARTER_FOODS } from '../demo'
import { addDays, dayOf, localDate, totals, type Food as FoodItem, type Meal } from '../model'
import { change, needMonth, useHealth } from '../store'
import { AddForm, Card, longDate, Meter, n0, newId, Notices, RemoveButton } from './parts'

const clock = () => { const t = new Date(); return `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}` }
const nums = (x: { kcal: number; protein: number; est?: boolean }) => `${x.est ? '~' : ''}${n0(x.kcal)} cal · ${n0(x.protein)} g protein`

/** /food — what was eaten on a day, and one-tap regulars. */
export function Food() {
  const { docs, loaded } = useHealth()
  const today = localDate()
  const [date, setDate] = useState(today)
  const [toast, setToast] = useState<{ text: string; undo: () => void } | null>(null)
  const [editing, setEditing] = useState(false)
  useEffect(() => { needMonth(date) }, [date])
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 6000); return () => clearTimeout(t) }, [toast])
  const day = dayOf(docs, date), t = totals(day), p = docs.profile
  const add = (m: Omit<Meal, 'id' | 'at'>) => {
    const meal: Meal = { ...m, id: newId(), at: date === today ? clock() : '12:00' }
    change({ type: 'meal.add', date, meal })
    setToast({ text: `Added ${m.name}`, undo: () => change({ type: 'meal.remove', date, id: meal.id }) })
  }
  const remove = (m: Meal) => {
    change({ type: 'meal.remove', date, id: m.id })
    setToast({ text: `Removed ${m.name}`, undo: () => change({ type: 'meal.add', date, meal: m }) })
  }
  const addFood = (f: FoodItem) => add({ name: f.name, kcal: f.kcal, protein: f.protein, ...(f.est ? { est: true } : {}) })
  return (
    <main className="screen">
      <div className="between">
        <button className="btn icon" aria-label="Day before" onClick={() => setDate(addDays(date, -1))}>‹</button>
        <h1 style={{ fontSize: '1.625rem' }} aria-live="polite">{date === today ? 'Food today' : longDate(date)}</h1>
        <button className="btn icon" aria-label="Day after" disabled={date >= today} onClick={() => setDate(addDays(date, 1))}>›</button>
      </div>
      <Notices />
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <Meter label="Calories" value={t.kcal} goal={p.kcal} goalText={p.kcal.toLocaleString('en-US')} unit="cal" />
        <Meter label="Protein" value={t.protein} goal={p.proteinMin} goalText={`${p.proteinMin}–${p.proteinMax} g`} unit="g" />
      </div>

      <Card title="Eaten">
        {day.meals.length === 0 && <div className="small muted">Nothing yet. Tap + on a food below.</div>}
        <div>
          {day.meals.map((m) => (
            <div key={m.id} className="food-row">
              <span style={{ minWidth: 0 }}><span style={{ display: 'block' }}>{m.name}</span><span className="small muted">{nums(m)}</span></span>
              <button className="x-btn" aria-label={`Remove ${m.name}`} onClick={() => remove(m)}>×</button>
            </div>
          ))}
        </div>
      </Card>

      <Card title="Your regulars" right={docs.foods.length > 0 && <button className="link-btn" onClick={() => setEditing(!editing)}>{editing ? 'Done' : 'Edit'}</button>}>
        {loaded && docs.foods.length === 0 && <button className="btn" onClick={() => STARTER_FOODS.forEach((food) => change({ type: 'food.save', food }))}>Start with common foods</button>}
        <div>
          {docs.foods.map((f) => (
            <div key={f.id} className="food-row">
              <span style={{ minWidth: 0 }}><span style={{ display: 'block' }}>{f.name} <span className="muted small">{f.unit}</span></span><span className="small muted">{nums(f)}</span></span>
              {editing ? <RemoveButton what={f.name} onRemove={() => change({ type: 'food.remove', id: f.id })} /> : <button className="add-btn" aria-label={`Add ${f.name}, ${f.unit}`} onClick={() => addFood(f)}>+</button>}
            </div>
          ))}
        </div>
        <AddForm button="New regular food" save="Save to regulars" fields={[{ key: 'name', label: 'Food', required: true }, { key: 'unit', label: 'Amount', hint: '1 cup', required: true }, { key: 'kcal', label: 'Calories', type: 'number', required: true }, { key: 'protein', label: 'Protein (g)', type: 'number', required: true }]}
          onSave={(v) => change({ type: 'food.save', food: { id: newId(), name: String(v.name), unit: String(v.unit), kcal: Number(v.kcal), protein: Number(v.protein) } })} />
      </Card>

      <Card title="Something else">
        <AddForm button="Add once" fields={[{ key: 'name', label: 'Food', required: true, wide: true }, { key: 'kcal', label: 'Calories', type: 'number', required: true }, { key: 'protein', label: 'Protein (g)', type: 'number' }]}
          onSave={(v) => add({ name: String(v.name), kcal: Number(v.kcal), protein: Number(v.protein ?? 0) })} />
        <div className="small muted">Don’t know the numbers? Send Claude a photo of the plate or label and ask it to log the meal here. “~” marks an estimate.</div>
      </Card>
      {toast && <div className="toast" role="status"><span>{toast.text}</span><button className="btn ghost" style={{ border: 0, color: 'var(--accent)', minHeight: 40 }} onClick={() => { toast.undo(); setToast(null) }}>Undo</button></div>}
    </main>
  )
}
