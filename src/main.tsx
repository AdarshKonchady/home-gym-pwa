import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import './styles.css'

registerSW({ immediate: true })

// TEMP preview-only: simulate the phone's text size with ?ts=1.3
const ts = new URLSearchParams(location.search).get('ts')
if (ts) document.documentElement.style.fontSize = `${Number(ts) * 100}%`

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
