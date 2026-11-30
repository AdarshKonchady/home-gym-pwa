import { useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'

/**
 * Tiny History-API router. Every screen has its own URL, so the phone's back/forward buttons and
 * the iOS swipe-back gesture move between screens. Each entry remembers its depth (`idx`) and
 * scroll position, so in-app back buttons can pop the real history and scroll is restored.
 */
interface HistState { idx: number; scroll: number }

const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

function state(): HistState {
  const s = history.state as Partial<HistState> | null
  return { idx: s?.idx ?? 0, scroll: s?.scroll ?? 0 }
}

if (typeof window !== 'undefined') {
  if (history.state?.idx == null) history.replaceState({ idx: 0, scroll: 0 }, '')
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual'
  window.addEventListener('popstate', () => {
    transition(() => notify(), 'back')
    const y = state().scroll
    requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo(0, y)))
  })
}

const reduceMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** Run a DOM update inside a View Transition where supported, for a gentle cross-fade/slide. */
function transition(update: () => void, dir: 'forward' | 'back' | 'none') {
  const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown }
  document.documentElement.dataset.nav = dir
  if (!doc.startViewTransition || reduceMotion() || dir === 'none') { update(); return }
  doc.startViewTransition(() => flushSync(update))
}

export function navigate(to: string, opts: { replace?: boolean } = {}) {
  if (to === location.pathname + location.search) return
  const cur = state()
  history.replaceState({ ...cur, scroll: window.scrollY }, '')
  const next: HistState = { idx: opts.replace ? cur.idx : cur.idx + 1, scroll: 0 }
  transition(() => {
    if (opts.replace) history.replaceState(next, '', to)
    else history.pushState(next, '', to)
    notify()
  }, opts.replace ? 'none' : 'forward')
  window.scrollTo(0, 0)
}

/** Go back `n` screens inside the app; if the app was opened deep (nothing to go back to), go to `fallback`. */
export function goBack(fallback = '/', n = 1) {
  if (state().idx >= n) history.go(-n)
  else navigate(fallback, { replace: true })
}

function subscribe(cb: () => void) {
  listeners.add(cb)
  return () => { listeners.delete(cb) }
}

const snapshot = () => location.pathname + location.search

export function useLocation(): { path: string; query: URLSearchParams } {
  const href = useSyncExternalStore(subscribe, snapshot, () => '/')
  const [path, search] = href.split('?')
  return { path: path.replace(/\/+$/, '') || '/', query: new URLSearchParams(search ?? '') }
}

/** Match `/program/:day/edit` style patterns; returns params or null. */
export function match(pattern: string, path: string): Record<string, string> | null {
  const p = pattern.split('/').filter(Boolean)
  const a = path.split('/').filter(Boolean)
  if (p.length !== a.length) return null
  const out: Record<string, string> = {}
  for (let i = 0; i < p.length; i++) {
    if (p[i].startsWith(':')) out[p[i].slice(1)] = decodeURIComponent(a[i])
    else if (p[i] !== a[i]) return null
  }
  return out
}

/** Add or remove one query parameter on the current URL (for sheets and focus views). */
export function withQuery(key: string, value: string | null): string {
  const q = new URLSearchParams(location.search)
  if (value == null) q.delete(key)
  else q.set(key, value)
  const s = q.toString()
  return location.pathname + (s ? `?${s}` : '')
}

/** Current depth in the app's history stack. */
export const historyIdx = () => state().idx

/** Return to the history entry at depth `idx` (e.g. the screen a workout was started from). */
export function goBackTo(idx: number, fallback = '/') {
  const d = state().idx - idx
  if (d > 0 && idx >= 0) history.go(-d)
  else navigate(fallback, { replace: true })
}
