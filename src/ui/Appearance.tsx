import { saveTheme, useTheme } from '../lib/theme'

const icon = { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const

const Sun = () => <svg {...icon}><circle cx="12" cy="12" r="4" /><path d="M12 3v1.500M12 19.500V21M3 12h1.500M19.500 12H21M5.600 5.600l1.100 1.100M17.300 17.300l1.100 1.100M18.400 5.600l-1.100 1.100M6.700 17.300l-1.100 1.100" /></svg>
const Moon = () => <svg {...icon}><path d="M20 14.500A8 8 0 0 1 9.500 4 8 8 0 1 0 20 14.500Z" /></svg>

/** Switches between light and dark straight away (phones). */
export function ThemeButton() {
  const { dark } = useTheme()
  return <button className="round-btn" aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} onClick={() => saveTheme(dark ? 'light' : 'dark')}>{dark ? <Sun /> : <Moon />}</button>
}

/** Light, dark, or whatever the device is set to. */
export function ThemeSwitch() {
  const { theme } = useTheme()
  return (
    <div className="seg theme-seg" role="group" aria-label="Appearance">
      <button aria-pressed={theme === 'light'} onClick={() => saveTheme('light')}><Sun />Light</button>
      <button aria-pressed={theme === 'dark'} onClick={() => saveTheme('dark')}><Moon />Dark</button>
      <button aria-pressed={theme === 'auto'} onClick={() => saveTheme('auto')}>Auto</button>
    </div>
  )
}

export function AppearanceCard() {
  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <h2>Light or dark</h2>
      <ThemeSwitch />
      <div className="small muted">Auto follows your device.</div>
    </div>
  )
}
