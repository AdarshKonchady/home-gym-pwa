import { exercise } from '../domain/exercises'
import { day, WEEK, WEEK_LABELS } from '../domain/program'
import { setTodaysDay, todaysDay, useToday } from './plan'

export function Program({ onPick }: { onPick: () => void }) {
  const info = useToday()
  const today = info ?? { ...todaysDay(), doneToday: false }
  return (
    <main className="screen">
      <div>
        <div className="eyebrow">4-day upper / lower split · muscle growth</div>
        <h1>Program</h1>
      </div>
      <div className="scroll">
        {WEEK_LABELS.map(([dow, label]) => {
          const id = WEEK[dow]
          if (!id) return <div key={dow} className="card dashed between small muted"><span>{label}</span><span>Rest</span></div>
          const t = day(id)
          const isToday = today.dayId === id
          return (
            <details key={dow} className="card" open={isToday}>
              <summary className="between" style={{ cursor: 'pointer', listStyle: 'none', minHeight: 32 }}>
                <span><span className="muted small">{label}</span> <strong style={{ marginLeft: 6 }}>{t.name}</strong> <span className="small muted">· {t.bias}</span></span>
                {isToday && <span className="tag added">Today</span>}
              </summary>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 10 }}>
                {t.slots.map((s) => (
                  <div key={s.exerciseId} className="between small">
                    <span>{exercise(s.exerciseId).name}</span>
                    <span className="muted">{s.sets} × {s.repMin}–{s.repMax}</span>
                  </div>
                ))}
                {!isToday && <button className="btn" style={{ marginTop: 6 }} onClick={() => { setTodaysDay(id); onPick() }}>Do {t.name} today</button>}
                {isToday && today.override && <button className="btn ghost small" onClick={() => { setTodaysDay(null); onPick() }}>Back to the scheduled day</button>}
              </div>
            </details>
          )
        })}
      </div>
      <div className="small muted">Each muscle gets about 10–14 hard sets a week. Plan a lighter deload week every 6th week.</div>
    </main>
  )
}
