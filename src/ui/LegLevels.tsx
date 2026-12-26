import { useLiveQuery } from 'dexie-react-hooks'
import { db, patchSettings } from '../db'
import { LEG_LEVELS, legLevelName, levelAdvice, type LegSession } from '../domain/levels'
import { isEdited, isLegsDay } from '../domain/program'
import type { LegLevel, Settings } from '../domain/types'

/** The last two legs workouts, newest first, with their sets. */
async function recentLegs(): Promise<LegSession[]> {
  const rows = await db.sessions.orderBy('startedAt').reverse().filter((x) => !!x.endedAt && isLegsDay(x.dayId)).limit(2).toArray()
  return Promise.all(rows.map(async (x) => ({ plan: x.plan, skipped: x.skipped, logs: await db.sets.where('sessionId').equals(x.id!).toArray() })))
}

/** Easy, Medium or Hard for the legs days, a nudge when it's time to change, and which leg is weaker. */
export function LegLevelCard({ dayId, settings }: { dayId: string; settings: Settings }) {
  const recent = useLiveQuery(recentLegs, [])
  const level = settings.legLevel
  const advice = recent ? levelAdvice(level, recent) : null
  const set = (legLevel: LegLevel) => void patchSettings({ legLevel })
  if (isEdited(dayId)) return <div className="card tight small muted">You edited this legs day, so the Easy, Medium and Hard levels don’t change it. Reset the day under Program to use them.</div>
  return (
    <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }} aria-label="Legs level">
      <div className="seg" role="group" aria-label="How hard">
        {LEG_LEVELS.map((l) => <button key={l.id} aria-pressed={l.id === level} onClick={() => set(l.id)}>{l.name}</button>)}
      </div>
      <div className="small">{LEG_LEVELS.find((l) => l.id === level)!.what}</div>
      {advice && <button className="btn accent-outline" style={{ height: 'auto', padding: '10px 14px', textAlign: 'left', justifyContent: 'flex-start' }} onClick={() => set(advice.to)}><span><span className="small" style={{ display: 'block', color: 'var(--text-2)', fontWeight: 500 }}>{advice.why}</span>Try {legLevelName(advice.to)} ›</span></button>}
      {!advice && level !== 'hard' && <div className="small muted">Move up after two legs workouts in a row with every set at the top of its range and 2 or more reps left.</div>}
      <div className="between" style={{ flexWrap: 'wrap' }}>
        <span className="small" id="weak-leg">Weaker leg goes first</span>
        <div className="row" style={{ gap: 6 }} role="group" aria-labelledby="weak-leg">
          {(['left', 'right'] as const).map((w) => <button key={w} className={`chip${settings.weakLeg === w ? ' picked' : ''}`} aria-pressed={settings.weakLeg === w} onClick={() => void patchSettings({ weakLeg: settings.weakLeg === w ? null : w })}>{w === 'left' ? 'Left' : 'Right'}</button>)}
        </div>
      </div>
    </section>
  )
}
