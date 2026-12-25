import { labFlag, localDate, type Lab, type MedicalList, type Note } from '../model'
import { change, useHealth } from '../store'
import { AddForm, Card, daysUntil, fullDate, newId, Notices, RemoveButton, type FieldDef } from './parts'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const save = (list: MedicalList, item: { id: string } & Record<string, unknown>) => change({ type: 'medical.save', list, item })
const gone = (list: MedicalList, id: string) => change({ type: 'medical.remove', list, id })
/** "Oct–Apr" for a run of months that may wrap round the year. */
export function season(ms: number[]): string {
  const start = ms.find((m) => !ms.includes(m === 1 ? 12 : m - 1)) ?? ms[0]
  let end = start
  while (ms.includes(end === 12 ? 1 : end + 1) && (end === 12 ? 1 : end + 1) !== start) end = end === 12 ? 1 : end + 1
  return `${MONTHS[start - 1]}–${MONTHS[end - 1]}`
}
const range = (l: Lab) => (l.low != null && l.high != null ? `${l.low}–${l.high}` : l.low != null ? `${l.low} or more` : l.high != null ? `up to ${l.high}` : '')

function LabTest({ name, rows }: { name: string; rows: Lab[] }) {
  const last = rows[rows.length - 1], f = labFlag(last)
  return (
    <details>
      <summary className="card-sum">
        <span style={{ minWidth: 0 }}><strong>{name}</strong><span className="small muted" style={{ display: 'block' }}>{fullDate(last.date)}{range(last) && ` · normal ${range(last)}`}</span></span>
        <span style={{ textAlign: 'right', flexShrink: 0 }}><strong>{last.value} {last.unit}</strong>{f && <span className="small" style={{ display: 'block', color: f === 'ok' ? 'var(--muted)' : 'var(--rest)' }}>{f === 'ok' ? '✓ In range' : f === 'low' ? '↓ Below range' : '↑ Above range'}</span>}</span>
      </summary>
      <table className="table" style={{ marginTop: 6 }}>
        <thead><tr><th>Date</th><th>Result</th><th>Lab’s range</th><th /></tr></thead>
        <tbody>{[...rows].reverse().map((l) => <tr key={l.id}><td>{fullDate(l.date)}</td><td>{l.value} {l.unit}</td><td>{range(l) || '—'}</td><td className="r"><RemoveButton what={`${l.test} from ${fullDate(l.date)}`} onRemove={() => gone('labs', l.id)} /></td></tr>)}</tbody>
      </table>
      {last.note && <div className="small muted">{last.note}</div>}
    </details>
  )
}

function Notes({ title, list, items, empty, button, label, detail }: { title: string; list: 'meds' | 'conditions'; items: Note[]; empty: string; button: string; label: string; detail: string }) {
  const fields: FieldDef[] = [{ key: 'name', label, required: true, wide: true }, { key: 'detail', label: detail, wide: true }]
  return (
    <Card title={title}>
      {!items.length && <div className="small muted">{empty}</div>}
      <div>{items.map((x) => <div key={x.id} className="food-row"><span style={{ minWidth: 0 }}><strong>{x.name}</strong><span className="small muted" style={{ display: 'block' }}>{x.detail}</span></span><RemoveButton what={x.name} onRemove={() => gone(list, x.id)} /></div>)}</div>
      <AddForm button={button} fields={fields} onSave={(v) => save(list, { id: newId(), name: v.name, detail: v.detail ?? '' })} />
    </Card>
  )
}

/** /medical — labs, vitamins, medications, conditions, what's due and questions for the doctor. */
export function Medical() {
  const { docs } = useHealth()
  const m = docs.medical
  const tests = new Map<string, Lab[]>()
  for (const l of [...m.labs].sort((a, b) => a.date.localeCompare(b.date))) tests.set(l.test, [...(tests.get(l.test) ?? []), l])
  return (
    <main className="screen">
      <h1>Medical</h1>
      <Notices />
      <div className="cols even"><div className="col">
      <Card title="Coming up">
        {!m.due.length && <div className="small muted">Nothing due.</div>}
        <div>{[...m.due].sort((a, b) => a.by.localeCompare(b.by)).map((x) => <div key={x.id} className="food-row"><span style={{ minWidth: 0 }}>{x.text}<span className="small" style={{ display: 'block', color: daysUntil(x.by) < 0 ? 'var(--rest)' : 'var(--muted)' }}>{daysUntil(x.by) < 0 ? 'Overdue since' : 'By'} {fullDate(x.by)}</span></span><RemoveButton what={x.text} onRemove={() => gone('due', x.id)} /></div>)}</div>
        <AddForm button="Add a reminder" fields={[{ key: 'text', label: 'What', required: true, wide: true }, { key: 'by', label: 'By', type: 'date', required: true }]} onSave={(v) => save('due', { id: newId(), ...v })} />
      </Card>
      <Card title="Lab results">
        {!tests.size && <div className="small muted">None yet. Add one, or send Claude the report and ask it to enter the values.</div>}
        {[...tests].map(([name, rows]) => <LabTest key={name} name={name} rows={rows} />)}
        <AddForm button="Add a result" start={{ date: localDate() }} fields={[{ key: 'test', label: 'Test', required: true, hint: 'Vitamin D' }, { key: 'date', label: 'Date', type: 'date', required: true }, { key: 'value', label: 'Result', type: 'number', required: true }, { key: 'unit', label: 'Unit', hint: 'ng/mL' }, { key: 'low', label: 'Range: low', type: 'number' }, { key: 'high', label: 'Range: high', type: 'number' }]} onSave={(v) => save('labs', { id: newId(), ...v })} />
        <div className="small muted">Copy the range from your own report. A result outside it isn’t a diagnosis; ask your doctor what it means.</div>
      </Card>
      <Card title="Questions for your doctor">
        <div>{m.questions.map((q) => (
          <div key={q.id} className="food-row">
            <button role="checkbox" aria-checked={!!q.done} className="tick" onClick={() => save('questions', { id: q.id, text: q.text, ...(q.done ? {} : { done: true }) })}><span className="box">{q.done && '✓'}</span><span style={q.done ? { color: 'var(--muted)', textDecoration: 'line-through' } : undefined}>{q.text}</span></button>
            <RemoveButton what="question" onRemove={() => gone('questions', q.id)} />
          </div>
        ))}</div>
        <AddForm button="Add a question" fields={[{ key: 'text', label: 'Question', required: true, wide: true }]} onSave={(v) => save('questions', { id: newId(), ...v })} />
      </Card>
      </div><div className="col">
      <Card title="Vitamins">
        <div>{m.vitamins.map((v) => <div key={v.id} className="food-row"><span style={{ minWidth: 0 }}><strong>{v.name}</strong><span className="small muted" style={{ display: 'block' }}>{v.dose}{v.months?.length ? ` · ${season(v.months)}` : ''}</span></span><RemoveButton what={v.name} onRemove={() => gone('vitamins', v.id)} /></div>)}</div>
        <AddForm button="Add a vitamin" fields={[{ key: 'name', label: 'Name', required: true, wide: true }, { key: 'dose', label: 'Dose', wide: true, hint: '1 tablet with food' }]} onSave={(v) => save('vitamins', { id: newId(), name: v.name, dose: v.dose ?? '' })} />
      </Card>
      <Notes title="Medications" list="meds" items={m.meds} empty="None listed." button="Add a medication" label="Medication" detail="Dose and how often" />
      <Notes title="Conditions and history" list="conditions" items={m.conditions} empty="None listed." button="Add a note" label="What" detail="Details" />
      </div></div>
      <div className="small muted">Leave out ID, insurance and record numbers.</div>
    </main>
  )
}
