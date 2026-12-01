import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import './styles.css'

registerSW({ immediate: true })

// Testing aid: ?textscale=1.5 previews a larger phone text size on a desktop browser.
// Phones never pass it, so the root size stays the browser's own and follows the OS setting.
const textScale = Number(new URLSearchParams(location.search).get('textscale'))
if (textScale >= 0.5 && textScale <= 3) document.documentElement.style.fontSize = `${textScale * 100}%`

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
