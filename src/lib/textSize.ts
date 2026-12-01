// The app's text size, as a percent of the phone's own text size.
// Kept in localStorage so it applies before the first paint, with no flash of the wrong size.
const KEY = 'textSize'
export const TEXT_SIZES = [70, 80, 90, 100, 110, 120, 130] as const
/** A step under the phone's own size: the app's type is already large, and big phone text adds to it. */
export const DEFAULT_TEXT_SIZE = 90

export function validTextSize(n: unknown): number {
  const v = Number(n)
  return (TEXT_SIZES as readonly number[]).includes(v) ? v : DEFAULT_TEXT_SIZE
}

/** The next size up (dir 1) or down (dir -1), stopping at the ends. */
export function stepTextSize(cur: number, dir: 1 | -1): number {
  const i = TEXT_SIZES.indexOf(validTextSize(cur) as (typeof TEXT_SIZES)[number])
  return TEXT_SIZES[Math.min(TEXT_SIZES.length - 1, Math.max(0, i + dir))]
}

export function readTextSize(): number {
  try { return validTextSize(localStorage.getItem(KEY) ?? DEFAULT_TEXT_SIZE) } catch { return DEFAULT_TEXT_SIZE }
}

/** Sets the root size. Percent keeps it relative to the phone's text size, so the Android setting still counts. */
export function applyTextSize(n: number) {
  // Testing aid: ?textscale=1.5 previews a larger phone text size on a desktop browser.
  const test = Number(new URLSearchParams(location.search).get('textscale'))
  const phone = test >= 0.5 && test <= 3 ? test : 1
  document.documentElement.style.fontSize = `${n * phone}%`
}

export function saveTextSize(n: number) {
  const v = validTextSize(n)
  try { localStorage.setItem(KEY, String(v)) } catch { /* ignore */ }
  applyTextSize(v)
}
