import { useEffect, useState, type ReactNode } from 'react'
import { localDate } from '../model'
import { useHealth } from '../store'
import { navigate } from '../../lib/router'

export const n0 = (x: number) => Math.round(x).toLocaleString('en-US')
const at = (d: string) => new Date(`${d}T12:00:00`)
export const longDate = (d: string) => at(d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
export const fullDate = (d: string) => at(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
export const shortDay = (d: string) => at(d).toLocaleDateString('en-US', { weekday: 'short' })
export const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
export const daysUntil = (d: string) => Math.round((at(d).getTime() - at(localDate()).getTime()) / 86400000)

/** Sample-data banner, or what's wrong with saving. */
export function Notices() {
  const h = useHealth()
  return (
    <>
      {h.status === 'demo' && <div className="card tight small" style={{ borderColor: 'color-mix(in srgb, var(--info) 45%, transparent)' }}><strong>Sample data.</strong> Try anything; nothing here is saved.</div>}
      {h.problem && <div className="card tight small" role="status" style={{ borderColor: 'color-mix(in srgb, var(--rest) 45%, transparent)' }}>{h.problem}</div>}
    </>
  )
}

/** Progress toward a target, with the number in words. */
export function Meter({ label, value, goal, goalText, unit, color }: { label: string; value: number; goal: number; goalText: string; unit: string; color: string }) {
  const left = goal - value
  return (
    <div className="meter">
      <div className="nums">
        <span><span className="small" style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 600, marginBottom: 4 }}><span className="dot" style={{ background: color }} />{label}</span><span className="big-num">{n0(value)}</span> <span className="muted small">{unit}</span></span>
        <span className="small muted">{left > 0 ? `${n0(left)} to go` : 'Target reached'}</span>
      </div>
      <div className="bar-track" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={goal} aria-valuenow={Math.min(goal, Math.round(value))}><div className="bar-fill" style={{ width: `${goal > 0 ? Math.min(100, (value / goal) * 100) : 0}%`, background: color }} /></div>
      <div className="small muted">Target {goalText}</div>
    </div>
  )
}

/** Daily values against a target. Tap a bar for its number; the same numbers are in the table below the charts. */
export function DayBars({ title, unit, data, goal, goalLabel, color }: { title: string; unit: string; data: { date: string; value: number; logged: boolean }[]; goal: number; goalLabel: string; color: string }) {
  const [pick, setPick] = useState<number | null>(null)
  const W = 320, H = 150, top = 18, base = 126, left = 4, right = 4
  const max = Math.max(goal * 1.15, ...data.map((d) => d.value)) || 1
  const y = (v: number) => base - ((base - top) * v) / max
  const step = (W - left - right) / data.length, bw = Math.min(26, step - 8)
  const p = pick != null ? data[pick] : null
  return (
    <div className="card">
      <div className="between"><h2>{title}</h2><span className="small muted" aria-live="polite">{p ? `${longDate(p.date)}: ${p.logged ? `${n0(p.value)} ${unit}` : 'not logged'}` : `Target ${goalLabel}`}</span></div>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="group" aria-label={`${title}, last ${data.length} days`} style={{ marginTop: 6 }}>
        <line x1={left} x2={W - right} y1={base} y2={base} stroke="var(--line-2)" strokeWidth="1" />
        <line x1={left} x2={W - right} y1={y(goal)} y2={y(goal)} stroke="var(--muted)" strokeWidth="1" strokeDasharray="4 4" />
        {data.map((d, i) => {
          const x = left + i * step + (step - bw) / 2, h = base - y(d.value)
          const r = Math.min(4, h)
          return (
            <g key={d.date} className="hit" role="button" tabIndex={0} aria-label={`${longDate(d.date)}: ${d.logged ? `${n0(d.value)} ${unit}` : 'not logged'}`} aria-pressed={pick === i}
              onClick={() => setPick(pick === i ? null : i)} onPointerEnter={(e) => { if (e.pointerType === 'mouse') setPick(i) }} onPointerLeave={(e) => { if (e.pointerType === 'mouse') setPick(null) }}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setPick(pick === i ? null : i) } }}>
              <rect x={left + i * step} y={0} width={step} height={H} fill="transparent" />
              {d.logged && h > 0 && <path className="bar" d={`M${x},${base}V${y(d.value) + r}q0,${-r} ${r},${-r}H${x + bw - r}q${r},0 ${r},${r}V${base}Z`} fill={color} opacity={pick == null || pick === i ? 1 : 0.45} />}
              <text x={left + i * step + step / 2} y={base + 16} textAnchor="middle">{shortDay(d.date)}</text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}

/** A short message with Undo that goes away by itself. */
export function useToast(): [ReactNode, (text: string, undo: () => void) => void] {
  const [toast, setToast] = useState<{ text: string; undo: () => void } | null>(null)
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 6000); return () => clearTimeout(t) }, [toast])
  return [toast && <div className="toast" role="status"><span>{toast.text}</span><button className="btn ghost" style={{ border: 0, color: 'var(--accent)', minHeight: 40 }} onClick={() => { toast.undo(); setToast(null) }}>Undo</button></div>, (text, undo) => setToast({ text, undo })]
}
export const clock = () => { const t = new Date(); return `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}` }

export function Card({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) {
  return <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}><div className="between"><h2>{title}</h2>{right}</div>{children}</section>
}
export const More = ({ to, children }: { to: string; children: ReactNode }) => <button className="link-btn" onClick={() => navigate(to)}>{children} ›</button>

export interface FieldDef { key: string; label: string; type?: 'text' | 'number' | 'date'; required?: boolean; wide?: boolean; hint?: string }
/** A small add form behind a button. Numbers come back as numbers, empty optional fields are left out. */
export function AddForm({ button, fields, save, onSave, start = {} }: { button: string; fields: FieldDef[]; save?: string; onSave: (v: Record<string, string | number>) => void; start?: Record<string, string> }) {
  const [open, setOpen] = useState(false)
  const [v, setV] = useState<Record<string, string>>(start)
  if (!open) return <button className="btn ghost" style={{ borderStyle: 'dashed', borderColor: 'var(--line-2)' }} onClick={() => { setV(start); setOpen(true) }}>+ {button}</button>
  const ok = fields.every((f) => (f.required ? !!v[f.key]?.trim() : true) && (f.type !== 'number' || !v[f.key] || Number.isFinite(Number(v[f.key]))))
  return (
    <form style={{ display: 'flex', flexDirection: 'column', gap: 10 }} onSubmit={(e) => {
      e.preventDefault()
      if (!ok) return
      onSave(Object.fromEntries(fields.filter((f) => v[f.key]?.trim()).map((f) => [f.key, f.type === 'number' ? Number(v[f.key]) : v[f.key].trim()])))
      setOpen(false)
    }}>
      <div className="fields">
        {fields.map((f, i) => (
          <label key={f.key} className="field" style={f.wide ? { gridColumn: '1 / -1' } : undefined}>{f.label}
            <input autoFocus={i === 0} type={f.type === 'number' ? 'text' : f.type ?? 'text'} inputMode={f.type === 'number' ? 'decimal' : undefined} placeholder={f.hint} value={v[f.key] ?? ''} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} />
          </label>
        ))}
      </div>
      <div className="row"><button type="submit" className="btn accent-outline" style={{ flex: 1 }} disabled={!ok}>{save ?? 'Add'}</button><button type="button" className="btn" style={{ flex: 1 }} onClick={() => setOpen(false)}>Cancel</button></div>
    </form>
  )
}

/** Remove, with a second tap to confirm. */
export function RemoveButton({ what, onRemove }: { what: string; onRemove: () => void }) {
  const [ask, setAsk] = useState(false)
  return ask
    ? <button className="x-btn" style={{ color: 'var(--danger)', fontSize: '0.9375rem' }} onClick={onRemove} onBlur={() => setAsk(false)}>Remove?</button>
    : <button className="x-btn" aria-label={`Remove ${what}`} onClick={() => setAsk(true)}>×</button>
}
