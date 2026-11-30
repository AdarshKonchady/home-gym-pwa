import { useState } from 'react'
import { db } from '../db'
import { ALL_EXERCISES, exercise, registerCustomExercises } from '../domain/exercises'
import { baseDay, type ProgramOverrides } from '../domain/program'
import type { DemoKey, Exercise, LoadKind, Muscle, Pattern, Settings, Slot } from '../domain/types'
import { Demo } from '../demo/Demo'
import { fmtClock } from '../lib/device'
import { IconBack, IconClose } from './Icons'

const MUSCLES: Muscle[] = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'quads', 'hamstrings', 'glutes', 'calves', 'abs']
const PATTERNS: [Pattern, string][] = [['push', 'Push'], ['pull', 'Pull'], ['squat', 'Squat'], ['hinge', 'Hinge'], ['lunge', 'Lunge'], ['arms', 'Arms'], ['raise', 'Raise'], ['legs', 'Leg machine'], ['calves', 'Calves'], ['core', 'Core']]
const LOADS: [LoadKind, string][] = [['powerblock', 'PowerBlocks'], ['bar', 'Straight bar'], ['ezbar', 'EZ bar'], ['leg', 'Leg attachment'], ['bodyweight', 'Bodyweight']]
const DEMOS: DemoKey[] = ['bench-flat', 'bench-incline', 'pushup', 'pullup', 'chinup', 'ohp-seated', 'row-one-arm', 'row-chest-supported', 'curl-ez', 'curl-incline', 'dip', 'skull-crusher', 'lateral-raise', 'goblet-squat', 'split-squat', 'rdl', 'rdl-single', 'step-up', 'reverse-lunge', 'leg-curl', 'leg-extension', 'calf-raise', 'knee-raise', 'leg-raise']

const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

function Stepper({ label, value, onChange, min, max, step = 1, fmt = String }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number; step?: number; fmt?: (v: number) => string }) {
  return (
    <div style={{ flex: 1 }}>
      <div className="small muted" style={{ marginBottom: 4 }}>{label}</div>
      <div className="stepper" style={{ minHeight: 44 }}>
        <button aria-label={`Less ${label}`} onClick={() => onChange(Math.max(min, value - step))} disabled={value <= min}>−</button>
        <span className="val" style={{ fontSize: 15 }}>{fmt(value)}</span>
        <button aria-label={`More ${label}`} onClick={() => onChange(Math.min(max, value + step))} disabled={value >= max}>+</button>
      </div>
    </div>
  )
}

export function DayEditor({ dayId, overrides, customExercises, onClose }: { dayId: string; settings: Settings; overrides: ProgramOverrides; customExercises: Exercise[]; onClose: () => void }) {
  const base = baseDay(dayId)
  const [slots, setSlots] = useState<Slot[]>(() => (overrides[dayId]?.slots ?? base.slots).map((s) => ({ ...s })))
  const [open, setOpen] = useState<number | null>(null)
  const [picking, setPicking] = useState<number | 'new' | null>(null)
  const [creating, setCreating] = useState(false)
  const [saving, setSaving] = useState(false)

  const update = (i: number, patch: Partial<Slot>) => setSlots((xs) => xs.map((s, j) => (j === i ? { ...s, ...patch } : s)))
  const move = (i: number, d: -1 | 1) => setSlots((xs) => {
    const j = i + d
    if (j < 0 || j >= xs.length) return xs
    const out = [...xs]; [out[i], out[j]] = [out[j], out[i]]
    return out
  })
  const save = async () => {
    setSaving(true)
    const next = { ...overrides, [dayId]: { slots } }
    await db.kv.put({ key: 'program', value: next })
    onClose()
  }
  const reset = async () => {
    const next = { ...overrides }
    delete next[dayId]
    await db.kv.put({ key: 'program', value: next })
    onClose()
  }

  if (creating) {
    return <CustomExerciseForm existing={customExercises} onCancel={() => setCreating(false)} onSaved={(ex) => {
      setCreating(false)
      if (picking === 'new') setSlots((xs) => [...xs, { exerciseId: ex.id, sets: 3, repMin: 8, repMax: 12, restSec: ex.kind === 'compound' ? 120 : 75 }])
      else if (typeof picking === 'number') update(picking, { exerciseId: ex.id })
      setPicking(null)
    }} />
  }

  if (picking != null) {
    const groups = PATTERNS.map(([p, label]) => [label, ALL_EXERCISES.filter((e) => e.pattern === p)] as const).filter(([, xs]) => xs.length)
    const taken = new Set(slots.map((s) => s.exerciseId))
    return (
      <main className="screen">
        <div className="between">
          <button className="btn icon" onClick={() => setPicking(null)} aria-label="Back"><IconBack /></button>
          <div style={{ fontWeight: 600 }}>{picking === 'new' ? 'Add exercise' : 'Change exercise'}</div>
          <div style={{ width: 44 }} />
        </div>
        <button className="btn accent-outline" onClick={() => setCreating(true)}>+ Create a custom exercise</button>
        <div className="scroll">
          {groups.map(([label, xs]) => (
            <div key={label} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div className="section-label">{label}</div>
              {xs.map((e) => (
                <button key={e.id} className="card tight ex-row" style={{ textAlign: 'left', opacity: taken.has(e.id) ? 0.5 : 1 }} disabled={taken.has(e.id)}
                  onClick={() => {
                    if (picking === 'new') setSlots((s) => [...s, { exerciseId: e.id, sets: 3, repMin: e.kind === 'compound' ? 8 : 10, repMax: e.kind === 'compound' ? 12 : 15, restSec: e.kind === 'compound' ? 120 : 75 }])
                    else update(picking, { exerciseId: e.id })
                    setPicking(null)
                  }}>
                  <div className="thumb"><Demo demo={e.demo} still={0.35} label="" crop /></div>
                  <div style={{ flex: 1 }}>
                    <div className="name">{e.name}</div>
                    <div className="sub">{e.primary.map(cap).join(', ')} · {e.kind}{taken.has(e.id) ? ' · already in this day' : ''}</div>
                  </div>
                </button>
              ))}
            </div>
          ))}
        </div>
      </main>
    )
  }

  return (
    <main className="screen">
      <div className="between">
        <button className="btn icon" onClick={onClose} aria-label="Close without saving"><IconClose /></button>
        <div style={{ fontWeight: 600 }}>Edit {base.name}</div>
        <div style={{ width: 44 }} />
      </div>
      <div className="small muted">Order matters: the first two compound lifts are the day's main lifts. They keep the most sets when time is short and get warm-ups.</div>
      <div className="scroll">
        {slots.map((s, i) => {
          const e = exercise(s.exerciseId)
          const isOpen = open === i
          return (
            <div key={`${s.exerciseId}-${i}`} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="between">
                <button className="row" style={{ background: 'none', border: 0, padding: 0, textAlign: 'left', flex: 1, minHeight: 44 }} onClick={() => setOpen(isOpen ? null : i)} aria-expanded={isOpen}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 15 }}>{i + 1}. {e.name}</div>
                    <div className="small muted">{s.sets} × {s.repMin}–{s.repMax} · {fmtClock(s.restSec)} rest</div>
                  </div>
                </button>
                <div className="row" style={{ gap: 4 }}>
                  <button className="btn icon" aria-label={`Move ${e.name} up`} onClick={() => move(i, -1)} disabled={i === 0}>↑</button>
                  <button className="btn icon" aria-label={`Move ${e.name} down`} onClick={() => move(i, 1)} disabled={i === slots.length - 1}>↓</button>
                </div>
              </div>
              {isOpen && (
                <>
                  <div className="row">
                    <Stepper label="Sets" value={s.sets} min={1} max={6} onChange={(v) => update(i, { sets: v })} />
                    <Stepper label="Rest" value={s.restSec} min={30} max={300} step={15} fmt={fmtClock} onChange={(v) => update(i, { restSec: v })} />
                  </div>
                  <div className="row">
                    <Stepper label="Min reps" value={s.repMin} min={3} max={s.repMax} onChange={(v) => update(i, { repMin: v })} />
                    <Stepper label="Max reps" value={s.repMax} min={s.repMin} max={30} onChange={(v) => update(i, { repMax: v })} />
                  </div>
                  <div className="row">
                    <button className="btn" style={{ flex: 1 }} onClick={() => setPicking(i)}>Change exercise</button>
                    <button className="btn danger" style={{ flex: 1 }} onClick={() => { setSlots((xs) => xs.filter((_, j) => j !== i)); setOpen(null) }} disabled={slots.length <= 1}>Remove</button>
                  </div>
                </>
              )}
            </div>
          )
        })}
        <button className="btn ghost" style={{ borderStyle: 'dashed', borderColor: 'var(--line-2)' }} onClick={() => setPicking('new')}>+ Add exercise</button>
      </div>
      <button className="btn ghost small" onClick={reset}>Reset {base.name} to the default plan</button>
      <button className="btn primary" onClick={save} disabled={saving || slots.length === 0}>Save {base.name}</button>
    </main>
  )
}

function CustomExerciseForm({ existing, onCancel, onSaved }: { existing: Exercise[]; onCancel: () => void; onSaved: (e: Exercise) => void }) {
  const [name, setName] = useState('')
  const [kind, setKind] = useState<'compound' | 'isolation'>('compound')
  const [pattern, setPattern] = useState<Pattern>('push')
  const [load, setLoad] = useState<LoadKind>('powerblock')
  const [primary, setPrimary] = useState<Muscle>('chest')
  const [demo, setDemo] = useState<DemoKey>('bench-flat')
  const [perSide, setPerSide] = useState(false)
  const [startLoad, setStartLoad] = useState(20)

  const save = async () => {
    const slug = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'exercise'
    let id = `custom-${slug}`
    for (let n = 2; existing.some((e) => e.id === id); n++) id = `custom-${slug}-${n}`
    const ex: Exercise = { id, name: name.trim(), kind, pattern, load, primary: [primary], secondary: [], perSide, startLoad: load === 'bodyweight' ? 0 : startLoad, cues: [], demo, swaps: [] }
    const all = [...existing, ex]
    await db.kv.put({ key: 'customExercises', value: all })
    registerCustomExercises(all) // available immediately, before the app re-reads storage
    onSaved(ex)
  }

  const sel = { background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--line)', borderRadius: 10, minHeight: 44, padding: '0 8px', width: '100%' }
  return (
    <main className="screen">
      <div className="between">
        <button className="btn icon" onClick={onCancel} aria-label="Back"><IconBack /></button>
        <div style={{ fontWeight: 600 }}>Custom exercise</div>
        <div style={{ width: 44 }} />
      </div>
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <label className="small muted">Name<input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Close-grip DB press" style={{ ...sel, marginTop: 4, fontSize: 16 }} /></label>
        <div className="seg" role="group" aria-label="Type">
          <button aria-pressed={kind === 'compound'} onClick={() => setKind('compound')}>Compound</button>
          <button aria-pressed={kind === 'isolation'} onClick={() => setKind('isolation')}>Isolation</button>
        </div>
        <label className="small muted">Equipment<select value={load} onChange={(e) => setLoad(e.target.value as LoadKind)} style={{ ...sel, marginTop: 4 }}>{LOADS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <label className="small muted">Main muscle<select value={primary} onChange={(e) => setPrimary(e.target.value as Muscle)} style={{ ...sel, marginTop: 4 }}>{MUSCLES.map((m) => <option key={m} value={m}>{cap(m)}</option>)}</select></label>
        <label className="small muted">Movement<select value={pattern} onChange={(e) => setPattern(e.target.value as Pattern)} style={{ ...sel, marginTop: 4 }}>{PATTERNS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        {load !== 'bodyweight' && (
          <label className="small muted">Starting weight ({load === 'powerblock' ? 'lb per hand' : 'kg of plates'})
            <input type="number" inputMode="decimal" min={0} value={startLoad} onChange={(e) => setStartLoad(Number(e.target.value))} style={{ ...sel, marginTop: 4, width: 120, fontSize: 16 }} />
          </label>
        )}
        <label className="toggle small"><span>One side at a time</span><input type="checkbox" checked={perSide} onChange={(e) => setPerSide(e.target.checked)} style={{ width: 22, height: 22, accentColor: 'var(--accent)' }} /></label>
        <label className="small muted">Closest animation<select value={demo} onChange={(e) => setDemo(e.target.value as DemoKey)} style={{ ...sel, marginTop: 4 }}>{DEMOS.map((d) => <option key={d} value={d}>{d.replace(/-/g, ' ')}</option>)}</select></label>
        <div className="demo"><Demo demo={demo} label={`Animation preview: ${demo}`} /></div>
      </div>
      <button className="btn primary" onClick={save} disabled={!name.trim()}>Save exercise</button>
    </main>
  )
}
