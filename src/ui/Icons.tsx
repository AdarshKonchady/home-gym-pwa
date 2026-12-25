const base = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true }

export const IconToday = () => <svg {...base}><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>
export const IconProgram = () => <svg {...base}><path d="M4 6h16M4 12h16M4 18h10" /></svg>
export const IconProgress = () => <svg {...base}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>
export const IconGear = () => <svg {...base}><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" /></svg>
export const IconClock = ({ size = 14 }: { size?: number }) => <svg {...base} width={size} height={size} stroke="var(--accent)"><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2 2M9 2h6" /></svg>
export const IconClose = () => <svg {...base} width={20} height={20}><path d="M6 6l12 12M18 6L6 18" /></svg>
export const IconBack = () => <svg {...base} width={20} height={20}><path d="M15 6l-6 6 6 6" /></svg>
export const IconPlay = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4l13 8-13 8z" /></svg>
export const IconCheck = () => <svg {...base} width={20} height={20} strokeWidth={2.6}><path d="M4 12l5 5L20 6" /></svg>
export const IconSwap = () => <svg {...base} width={20} height={20}><path d="M7 7h13l-4-4M17 17H4l4 4" /></svg>
export const IconUp = () => <svg {...base} width={16} height={16} stroke="var(--accent)"><path d="M12 19V5M5 12l7-7 7 7" /></svg>
export const IconChevron = () => <svg {...base} width={12} height={12} strokeWidth={2.4} stroke="var(--muted)"><path d="M6 9l6 6 6-6" /></svg>
export const IconSound = ({ on }: { on: boolean }) => <svg {...base} width={20} height={20}><path d="M11 5L6 9H3v6h3l5 4z" />{on ? <path d="M15.5 8.5a5 5 0 010 7M18.5 5.5a9 9 0 010 13" /> : <path d="M16 9l5 6M21 9l-5 6" />}</svg>
export const IconGrid = ({ size = 20 }: { size?: number }) => <svg {...base} width={size} height={size}><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></svg>
export const IconFood = () => <svg {...base}><path d="M5 3v7a3 3 0 006 0V3M8 3v18M19 21V3c-3 1-4 4-4 8h4" /></svg>
export const IconDumbbell = () => <svg {...base}><path d="M6 7v10M3 9v6M18 7v10M21 9v6M6 12h12" /></svg>
export const IconMedical = () => <svg {...base}><rect x="4" y="4" width="16" height="16" rx="3" /><path d="M12 8v8M8 12h8" /></svg>
export const IconSettings = () => <svg {...base}><path d="M4 7h9M19 7h1M4 17h1M11 17h9" /><circle cx="16" cy="7" r="3" /><circle cx="8" cy="17" r="3" /></svg>
export const IconBook = () => <svg {...base}><path d="M12 6c-2-1.500-5-2-8-2v14c3 0 6 .5 8 2 2-1.500 5-2 8-2V4c-3 0-6 .5-8 2ZM12 6v14" /></svg>
