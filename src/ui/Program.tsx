import { useState } from 'react'
import { exercise } from '../domain/exercises'
import { cycleLabel } from '../domain/cycle'
import { day, isEdited, WEEK, WEEK_LABELS } from '../domain/program'
import { setDeloadThisWeek, setTodaysDay, todaysDay, useCycle, useToday } from './plan'
import { navigate } from '../lib/router'

export function Program() {
  const onPick = () => navigate('/')
  const onEdit = (id: string) => navigate(`/program/${id}/edit`)
  // remember expanded days so coming back from the editor lands where you left
  const [openIds, setOpenIds] = useState<Set<string>>(() => {
    try { return new Set(JSON.parse(sessionStorage.getItem('program:open') ?? '[]') as string[]) } catch { return new Set() }
  })
  const toggleOpen = (id: string, isToday: boolean, open: boolean) => setOpenIds((prev) => {
    const next = new Set(prev)
    next.delete(id); next.delete(`-${id}`)
    if (open && !isToday) next.add(id)
    if (!open && isToday) next.add(`-${id}`)
    try { sessionStorage.setItem('program:open', JSON.stringify([...next])) } catch { /* ignore */ }
    return next
  })
  const info = useToday()
  const ctx = useCycle()
  const today = info ?? { ...todaysDay(), doneToday: false }
  return (
    <main className="screen">
      <div>
        <div className="eyebrow">4-day upper / lower split · muscle growth</div>
        <h1>Program</h1>
      </div>
      {ctx && (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="between"><h2>Training week {ctx.cycle.week}</h2><span className="small muted">6-week blocks</span></div>
          <div className="small" style={{ color: ctx.cycle.deload ? 'var(--info)' : 'var(--muted)' }}>{cycleLabel(ctx.cycle)}</div>
          <div className="row" style={{ gap: 4 }} aria-hidden="true">
            {[1, 2, 3, 4, 5, 6].map((w) => <div key={w} style={{ flex: 1, height: 6, borderRadius: 3, background: w === 6 ? 'rgba(142,197,255,0.35)' : w <= ctx.cycle.weekInBlock ? 'var(--accent)' : 'var(--line)', outline: w === ctx.cycle.weekInBlock ? '2px solid var(--text)' : undefined }} />)}
          </div>
          {ctx.cycle.weekInBlock !== 6 && (
            <label className="toggle small">
              <span>Deload this week (feeling beat up, sore joints, or sleep has been bad)</span>
              <input type="checkbox" checked={ctx.cycle.deload} onChange={(e) => void setDeloadThisWeek(e.target.checked)} style={{ width: 22, height: 22, accentColor: 'var(--accent)', flexShrink: 0 }} />
            </label>
          )}
        </div>
      )}
      <div className="scroll">
        {WEEK_LABELS.map(([dow, label]) => {
          const id = WEEK[dow]
          if (!id) return <div key={dow} className="card dashed between small muted"><span>{label}</span><span>Rest</span></div>
          const t = day(id)
          const isToday = today.dayId === id
          return (
            <details key={dow} className="card" open={openIds.has(id) || (isToday && !openIds.has(`-${id}`))}
              onToggle={(e) => toggleOpen(id, isToday, (e.currentTarget as HTMLDetailsElement).open)}>
              <summary className="between" style={{ cursor: 'pointer', listStyle: 'none', minHeight: 32 }}>
                <span><span className="muted small">{label}</span> <strong style={{ marginLeft: 6 }}>{t.name}</strong> <span className="small muted">· {t.bias}</span></span>
                <span className="row" style={{ gap: 6 }}>{isEdited(id) && <span className="tag">Edited</span>}{isToday && <span className="tag added">Today</span>}</span>
              </summary>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 10 }}>
                {t.slots.map((s) => (
                  <div key={s.exerciseId} className="between small">
                    <span>{exercise(s.exerciseId).name}</span>
                    <span className="muted">{s.sets} × {s.repMin}–{s.repMax}</span>
                  </div>
                ))}
                <button className="btn" style={{ marginTop: 6 }} onClick={() => onEdit(id)}>Edit {t.name}</button>
                {!isToday && <button className="btn" onClick={() => { setTodaysDay(id); onPick() }}>Do {t.name} today</button>}
                {isToday && today.override && <button className="btn ghost small" onClick={() => { setTodaysDay(null); onPick() }}>Back to the scheduled day</button>}
              </div>
            </details>
          )
        })}
      </div>
      <div className="small muted">Each muscle starts at about 10–14 hard sets a week. Weeks 3–5 add sets to lifts that are still progressing; week 6 is a deload with half the sets.</div>
    </main>
  )
}
