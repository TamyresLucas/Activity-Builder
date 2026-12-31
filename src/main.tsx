import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { keepCaretOnFocus } from './caretAtEnd'
import { applyTheme } from './theme'

applyTheme()

// A field that opens with all its text selected puts the cursor at the end instead (Zolin, 2026-11-20).
keepCaretOnFocus()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
