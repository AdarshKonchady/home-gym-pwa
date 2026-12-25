import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import { applyTextSize, readTextSize } from './lib/textSize'
import { applyTheme } from './lib/theme'
import './styles.css'

registerSW({ immediate: true })

// The text size chosen in Settings, as a percent of the phone's own text size.
applyTextSize(readTextSize())
applyTheme()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
