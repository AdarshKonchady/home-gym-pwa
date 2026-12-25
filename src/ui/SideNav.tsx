import type { ReactNode } from 'react'
import { useHealth } from '../health/store'
import { navigate, useLocation } from '../lib/router'
import { ThemeSwitch } from './Appearance'
import { IconBook, IconDumbbell, IconFood, IconGear, IconMedical, IconProgram, IconProgress, IconSettings, IconToday } from './Icons'

interface Item { path: string; label: string; icon: ReactNode; on: (p: string) => boolean; sub?: boolean }
const is = (path: string) => (p: string) => p === path
const ITEMS: Item[] = [
  { path: '/hub', label: 'Today', icon: <IconToday />, on: is('/hub') },
  { path: '/food', label: 'Food', icon: <IconFood />, on: is('/food') },
  { path: '/medical', label: 'Medical', icon: <IconMedical />, on: is('/medical') },
  { path: '/reports', label: 'Reports', icon: <IconProgress />, on: is('/reports') },
]
const TRAIN: Item[] = [
  { path: '/', label: 'Workout', icon: <IconDumbbell />, on: (p) => p === '/' || p.startsWith('/today') || p.startsWith('/workout') || p === '/care' },
  { path: '/program', label: 'Program', icon: <IconProgram />, on: (p) => p.startsWith('/program') },
  { path: '/progress', label: 'Progress', icon: <IconProgress />, on: is('/progress') },
  { path: '/moves', label: 'Learn the moves', icon: <IconBook />, on: (p) => p.startsWith('/moves') },
  { path: '/gear', label: 'Gear', icon: <IconGear />, on: (p) => p.startsWith('/gear') },
]

/** Wide screens: everything in one list on the left. Phones use the tabs at the bottom instead. */
export function SideNav() {
  const { status } = useHealth()
  const { path } = useLocation()
  if (status !== 'ready' && status !== 'demo') return null
  const row = (t: Item) => <button key={t.path} aria-current={t.on(path) ? 'page' : undefined} onClick={() => navigate(t.path)}>{t.icon}{t.label}</button>
  return (
    <aside className="side">
      <div className="side-name">Health</div>
      <nav aria-label="Main">
        {ITEMS.map(row)}
        <div className="side-label">Training</div>
        {TRAIN.map(row)}
      </nav>
      <div className="side-end">
        {row({ path: '/targets', label: 'Settings', icon: <IconSettings />, on: is('/targets') })}
        <ThemeSwitch />
      </div>
    </aside>
  )
}
