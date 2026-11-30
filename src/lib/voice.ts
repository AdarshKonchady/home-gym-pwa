/** Spoken cues through the Web Speech API. Silently does nothing where unsupported. */
let enabled = false

export function setVoiceEnabled(on: boolean) {
  enabled = on
  if (!on) stopSpeaking()
}

function synth(): SpeechSynthesis | null {
  return typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null
}

/** iOS only speaks after a tap has started speech once; call from a click handler. */
export function unlockVoice() {
  const s = synth()
  if (!s || !enabled) return
  const u = new SpeechSynthesisUtterance(' ')
  u.volume = 0
  s.speak(u)
}

export function say(text: string, opts: { interrupt?: boolean; rate?: number } = {}) {
  const s = synth()
  if (!s || !enabled || !text) return
  if (opts.interrupt !== false) s.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.rate = opts.rate ?? 1.05
  u.lang = 'en-US'
  s.speak(u)
}

export function stopSpeaking() {
  synth()?.cancel()
}

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty']
export const numberWord = (n: number) => WORDS[n] ?? String(n)

/** "35 lb" -> "35 pounds", "Bar + 5 kg" -> "bar plus 5 kilos", for natural speech. */
export function spokenLoad(label: string) {
  return label.replace(/\+/g, 'plus').replace(/\blb\b/g, 'pounds').replace(/\bkg\b/g, 'kilos').replace(/\bBW\b/, 'bodyweight')
}
