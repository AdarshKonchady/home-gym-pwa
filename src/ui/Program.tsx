import { useState } from 'react'
import { exercise } from '../domain/exercises'
import { cycleLabel } from '../domain/cycle'
import { CARE_PHASES, careDaysFor, day, isEdited, plannedDay, plannedRows, WEEK_LABELS, WEEKLY_SET_TARGET } from '../domain/program'
import { MUSCLES, weeklyVolume } from '../domain/volume'
import type { Settings } from '../domain/types'
import { effectiveWeek, resetWeek, setDeloadThisWeek, swappedThisWeek, switchToday, todaysDay, useCycle, useToday, useWeekVersion } from './plan'
import { navigate } from '../lib/router'
import { LinkRow } from './Setup'

const SHORT: Record<string, string> = { 'upper-a': 'UA', 'lower-a': 'LA', 'upper-b': 'UB', 'lower-b': 'LB', arms: 'Arms', 'al-a': 'A+L', 'al-b': 'A+L', 'al-c': 'A+L' }
const fmtSets = (n: number) => (Number.isInteger(n) ? String(n) : `${Math.floor(n)}½`)

export function Program({ settings }: { settings: Settings }) {
  const onPick = () => navigate('/', { replace: true })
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
  const info = useToday(settings)
  const ctx = useCycle()
  const today = info ?? { ...todaysDay(settings), doneToday: false }
  useWeekVersion()
  const week = effectiveWeek(settings)
  const swapped = swappedThisWeek(settings)
  const perWeek = CARE_PHASES.find((p) => p.id === settings.carePhase)?.perWeek ?? 3
  const careDays = settings.care ? careDaysFor(settings.trainDays, settings.foosballDays, perWeek) : []
  const vol = weeklyVolume(['upper-a', 'lower-a', 'upper-b', 'lower-b'].map((id) => plannedDay(id, settings)))
  const low = MUSCLES.filter(([m]) => vol[m] < WEEKLY_SET_TARGET.min)
  const reached = MUSCLES.length - low.length
  return (
    <main className="screen flow">
      <div>
        <div className="eyebrow">4-day upper / lower split · muscle growth</div>
        <h1>Program</h1>
      </div>

      <button className="card" onClick={() => navigate('/program/days')} aria-label="Your week. Change training days and foosball nights" style={{ textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span className="between" style={{ width: '100%' }}><h2>Your week{swapped.length > 0 && <span className="tag moved" style={{ marginLeft: 8 }}>Swapped</span>}</h2><span className="small" style={{ color: 'var(--accent)' }}>Change days ›</span></span>
        <span style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 4, width: '100%' }} aria-hidden="true">
          {WEEK_LABELS.map(([d, label]) => {
            const id = week[d]
            const foos = settings.foosballDays.includes(d)
            return (
              <span key={d} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, padding: '6px 0', borderRadius: 8, background: id ? 'color-mix(in srgb, var(--accent) 12%, transparent)' : 'var(--bg)', outline: swapped.includes(d) ? '1px dashed var(--rest)' : undefined }}>
                <span className="small muted">{label}</span>
                <span style={{ fontSize: '0.875rem', fontWeight: 700, color: id ? 'var(--accent)' : foos ? 'var(--info)' : 'var(--faint)' }}>{id ? SHORT[id] : foos ? 'Foos' : careDays.includes(d) ? 'care' : '—'}</span>
              </span>
            )
          })}
        </span>
      </button>

      {swapped.length > 0 && (
        <div className="card tight between small" style={{ borderColor: 'color-mix(in srgb, var(--rest) 40%, transparent)' }}>
          <span className="muted">You swapped days this week. Next week goes back to the plan.</span>
          <button className="btn ghost small" style={{ minHeight: 40, flexShrink: 0 }} onClick={resetWeek}>Undo swaps</button>
        </div>
      )}
      {ctx && (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="between"><h2>Training week {ctx.cycle.week}</h2><span className="small muted">6-week blocks</span></div>
          <div className="small" style={{ color: ctx.cycle.deload ? 'var(--info)' : 'var(--muted)' }}>{cycleLabel(ctx.cycle)}</div>
          <div className="row" style={{ gap: 4 }} aria-hidden="true">
            {[1, 2, 3, 4, 5, 6].map((w) => <div key={w} style={{ flex: 1, height: 6, borderRadius: 3, background: w === 6 ? 'color-mix(in srgb, var(--info) 35%, transparent)' : w <= ctx.cycle.weekInBlock ? 'var(--accent)' : 'var(--line)', outline: w === ctx.cycle.weekInBlock ? '2px solid var(--text)' : undefined }} />)}
          </div>
          {ctx.cycle.weekInBlock !== 6 && (
            <label className="toggle small">
              <span>Deload this week (feeling beat up, sore joints, or sleep has been bad)</span>
              <input type="checkbox" checked={ctx.cycle.deload} onChange={(e) => void setDeloadThisWeek(e.target.checked)} style={{ width: 22, height: 22, accentColor: 'var(--accent)', flexShrink: 0 }} />
            </label>
          )}
        </div>
      )}
      <div className="card"><LinkRow to="/moves" sub="Moving demos and plain steps for every exercise">Learn the moves</LinkRow></div>
      <div className="scroll">
        {WEEK_LABELS.map(([dow, label]) => {
          const id = week[dow]
          if (!id) {
            const foos = settings.foosballDays.includes(dow)
            const care = careDays.includes(dow)
            return <div key={dow} className="card dashed between small muted"><span>{label}</span><span style={{ color: foos ? 'var(--info)' : undefined }}>{foos ? `Foosball${settings.care ? ' · warm-up first' : ''}` : care ? 'Rest · triceps care' : 'Rest'}</span></div>
          }
          const t = day(id)
          const rows = plannedRows(id, settings)
          const isToday = today.dayId === id
          return (
            <details key={dow} className="card" open={openIds.has(id) || (isToday && !openIds.has(`-${id}`))}
              onToggle={(e) => toggleOpen(id, isToday, (e.currentTarget as HTMLDetailsElement).open)}>
              <summary className="between" style={{ cursor: 'pointer', listStyle: 'none', minHeight: 32 }}>
                <span><span className="muted small">{label}</span> <strong style={{ marginLeft: 6 }}>{t.name}</strong> <span className="small muted">· {t.bias}</span></span>
                <span className="row" style={{ gap: 6 }}>{settings.foosballDays.includes(dow) && <span className="tag" style={{ color: 'var(--info)' }}>Foosball</span>}{swapped.includes(dow) && <span className="tag moved">Swapped</span>}{isEdited(id) && <span className="tag">Edited</span>}{isToday && <span className="tag added">Today</span>}</span>
              </summary>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 10 }}>
                {rows.map((r) => {
                  const orig = exercise(r.from).name
                  const slot = r.slot ?? t.slots.find((x) => x.exerciseId === r.from)!
                  return (
                    <div key={r.from} className="between small" style={{ gap: 8 }}>
                      <span style={{ minWidth: 0 }}>
                        {r.why ? <><span className="muted" style={{ textDecoration: 'line-through' }}>{orig}</span>{r.slot ? <> → {exercise(r.slot.exerciseId).name}</> : null}</> : orig}
                        {r.why && <span className={`tag ${r.why === 'care' ? 'superset' : 'moved'}`} style={{ marginLeft: 6 }}>{r.why === 'care' ? 'Care swap' : r.slot ? 'Gear swap' : 'No gear'}</span>}
                      </span>
                      <span className="muted" style={{ whiteSpace: 'nowrap' }}>{r.slot ? `${slot.sets} × ${slot.repMin}–${slot.repMax}` : 'skipped'}</span>
                    </div>
                  )
                })}
                <button className="btn" style={{ marginTop: 6 }} onClick={() => onEdit(id)}>Edit {t.name}</button>
                {!isToday && <button className="btn" onClick={() => { switchToday(settings, id); onPick() }}>Do {t.name} today</button>}
              </div>
            </details>
          )
        })}
      </div>
      <div className="card small" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div className="between"><strong>Planned hard sets a week</strong><span className="muted">target {WEEKLY_SET_TARGET.min}–{WEEKLY_SET_TARGET.max}</span></div>
        <div className="muted">{reached} of {MUSCLES.length} muscle groups reach {WEEKLY_SET_TARGET.min}+, counting presses and rows at half a set for the muscles that help.{low.length ? ` Below: ${low.map(([m, l]) => `${l.toLowerCase()} ${fmtSets(vol[m])}`).join(', ')}${settings.care && low.some(([m]) => m === 'forearms' || m === 'triceps') ? ' (care sessions add more forearm and triceps work)' : ''}.` : ''}</div>
        <div className="muted">Weeks 3–5 add sets to lifts that are still progressing; week 6 is a deload with half the sets.</div>
      </div>
    </main>
  )
}
