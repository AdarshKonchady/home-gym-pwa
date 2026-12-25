import type { Due } from '../model'
import { change, useHealth } from '../store'
import { AddForm, Card, daysUntil, fullDate, More, newId } from './parts'

/** "in 5 days", "today", "3 days overdue": how far off a reminder is. */
export function whenText(days: number): string {
  if (days === 0) return 'today'
  const n = Math.abs(days), t = n < 60 ? `${n} day${n === 1 ? '' : 's'}` : `${Math.round(n / 30)} months`
  return days < 0 ? `${t} overdue` : days === 1 ? 'tomorrow' : `in ${t}`
}
export const soonest = (due: Due[]) => [...due].sort((a, b) => a.by.localeCompare(b.by))

/** Reminders, soonest first. On Today it shows the first few; under Medical it shows all, with a way to add one. */
export function Reminders({ limit, show }: { limit?: number; show: (text: string, undo: () => void) => void }) {
  const { docs } = useHealth()
  const all = soonest(docs.medical.due), list = limit ? all.slice(0, limit) : all
  const done = (x: Due) => {
    change({ type: 'medical.remove', list: 'due', id: x.id })
    show('Reminder done', () => change({ type: 'medical.save', list: 'due', item: { ...x } }))
  }
  return (
    <Card title="Reminders" right={limit ? <More to="/medical">{all.length > limit ? `All ${all.length}` : 'Medical'}</More> : undefined}>
      {!all.length && <div className="small muted">{limit ? 'Nothing coming up. Add reminders under Medical.' : 'Nothing coming up.'}</div>}
      <div>{list.map((x) => {
        const d = daysUntil(x.by)
        return (
          <div key={x.id} className="food-row" style={{ padding: '8px 0' }}>
            <span style={{ minWidth: 0 }}>{x.text}<span className="small" style={{ display: 'block', color: d <= 7 ? 'var(--rest)' : 'var(--muted)', fontWeight: d <= 7 ? 600 : undefined }}>By {fullDate(x.by)} · {whenText(d)}</span></span>
            <button className="btn accent-outline" style={{ flexShrink: 0, minHeight: 44 }} aria-label={`Done: ${x.text}`} onClick={() => done(x)}>Done</button>
          </div>
        )
      })}</div>
      {!limit && <AddForm button="Add a reminder" fields={[{ key: 'text', label: 'What', required: true, wide: true }, { key: 'by', label: 'By', type: 'date', required: true }]} onSave={(v) => change({ type: 'medical.save', list: 'due', item: { id: newId(), ...v } })} />}
    </Card>
  )
}
