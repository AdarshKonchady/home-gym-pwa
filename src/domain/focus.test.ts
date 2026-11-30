import { describe, expect, it } from 'vitest'
import { candidateFor, rotationFrom, swapInto, swappedDays, type Week } from './focus'
import { armsForGameNight, day, isCareDay, isExtraDay, ROTATION, scheduleWeek } from './program'

// Adarsh's week with foosball on Tuesday: Mon UB, Tue LB, Thu UA, Fri LA
const week = (): Week => ({ 0: null, 1: 'upper-b', 2: 'lower-b', 3: null, 4: 'upper-a', 5: 'lower-a', 6: null })

describe('switching today’s workout', () => {
  it('trades places with the day it pulls forward', () => {
    const r = swapInto(week(), 1, 'lower-b', [2])
    expect(r.week[1]).toBe('lower-b')
    expect(r.week[2]).toBe('upper-b')
    expect(r.moved).toEqual({ id: 'upper-b', to: 2 })
    expect(Object.values(r.week).filter(Boolean)).toHaveLength(4)
  })

  it('an arms session moves today’s day to the next free day, skipping foosball nights', () => {
    const r = swapInto(week(), 1, 'arms', [3])
    expect(r.week[1]).toBe('arms')
    expect(r.moved).toEqual({ id: 'upper-b', to: 6 })
  })

  it('on a rest day it pulls a later day forward and leaves that day free', () => {
    const r = swapInto(week(), 3, 'upper-a')
    expect(r.week[3]).toBe('upper-a')
    expect(r.week[4]).toBeNull()
    expect(r.freed).toBe(4)
    expect(r.moved).toBeNull()
  })

  it('picking a day already past this week keeps today’s day by moving it on', () => {
    const r = swapInto(week(), 5, 'upper-b')
    expect(r.week[5]).toBe('upper-b')
    expect(r.week[1]).toBe('upper-b')
    expect(r.moved).toEqual({ id: 'lower-a', to: 6 })
  })

  it('says so when no free day is left', () => {
    const full: Week = { 0: 'lower-a', 1: 'upper-a', 2: 'lower-a', 3: 'upper-b', 4: 'lower-b', 5: 'upper-a', 6: 'lower-b' }
    expect(swapInto(full, 6, 'arms').moved).toEqual({ id: 'lower-b', to: null })
  })

  it('picking the same day changes nothing', () => {
    const r = swapInto(week(), 1, 'upper-b')
    expect(r.week).toEqual(week())
    expect(r.moved).toBeNull()
  })

  it('reports the swapped days', () => {
    expect(swappedDays(week(), swapInto(week(), 1, 'lower-b').week)).toEqual([1, 2])
  })
})

describe('the Upper / Legs / Arms choices', () => {
  const rot = rotationFrom(ROTATION, 'upper-b')
  it('offers today’s own day, then the next one of that kind this week', () => {
    expect(candidateFor('upper', week(), 1, rot, day)).toEqual({ id: 'upper-b', from: 1 })
    expect(candidateFor('lower', week(), 1, rot, day)).toEqual({ id: 'lower-b', from: 2 })
  })
  it('falls back to the rotation once the week has none left', () => {
    expect(candidateFor('upper', week(), 0, rot, day)).toEqual({ id: 'upper-b', from: null })
    expect(candidateFor('lower', week(), 0, rot, day)).toEqual({ id: 'lower-b', from: null })
  })
  it('rotation wraps round from the next day', () => {
    expect(rotationFrom(ROTATION, 'upper-b')).toEqual(['upper-b', 'lower-b', 'upper-a', 'lower-a'])
  })
  it('matches the calendar week for Tuesday foosball', () => {
    expect(scheduleWeek([1, 2, 4, 5], [2])).toEqual(week())
  })
})

describe('the arms session', () => {
  it('is an extra that never moves the rotation on, and not a care session', () => {
    expect(isExtraDay('arms')).toBe(true)
    expect(isCareDay('arms')).toBe(false)
    expect(isExtraDay('upper-a')).toBe(false)
    expect(day('arms').slots.map((s) => s.exerciseId)).toEqual(['hammer-curl', 'incline-curl', 'lateral-raise', 'oh-tri-ext'])
  })
  it('keeps triceps light and fast on a foosball night', () => {
    const t = armsForGameNight(day('arms'))
    expect(t.slots.some((s) => s.exerciseId === 'oh-tri-ext')).toBe(false)
    expect(t.slots.find((s) => s.exerciseId === 'fast-tri-ext')).toMatchObject({ sets: 2, repMin: 10, repMax: 10 })
  })
})
