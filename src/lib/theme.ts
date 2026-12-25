// Light or dark. "auto" follows the phone. Kept in localStorage so it applies before the first paint.
import { useSyncExternalStore } from 'react'

export type Theme = 'auto' | 'light' | 'dark'
const KEY = 'theme'
const subs = new Set<() => void>()
const phone = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null
phone?.addEventListener('change', () => subs.forEach((f) => f()))

export function readTheme(): Theme {
  try { const t = localStorage.getItem(KEY); return t === 'light' || t === 'dark' ? t : 'auto' } catch { return 'auto' }
}
export const isDark = (t: Theme = readTheme()) => (t === 'auto' ? !!phone?.matches : t === 'dark')

/** Sets the colours, and the bar around the app on phones. */
export function applyTheme(t: Theme = readTheme()) {
  const root = document.documentElement
  if (t === 'auto') delete root.dataset.theme; else root.dataset.theme = t
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => {
    m.content = (t === 'auto' ? m.media.includes('dark') : t === 'dark') ? '#1a2234' : '#f1f4fa'
  })
}
export function saveTheme(t: Theme) {
  try { if (t === 'auto') localStorage.removeItem(KEY); else localStorage.setItem(KEY, t) } catch { /* ignore */ }
  applyTheme(t)
  subs.forEach((f) => f())
}
/** The choice, and whether it shows as dark right now. */
export function useTheme(): { theme: Theme; dark: boolean } {
  const v = useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f) } }, () => `${readTheme()} ${isDark()}`)
  const [theme, dark] = v.split(' ')
  return { theme: theme as Theme, dark: dark === 'true' }
}
