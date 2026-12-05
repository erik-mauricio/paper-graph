// App entry point (loaded by index.html): global styles and the root component,
// behind the access code check (features/access/AccessGate).
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../styles/index.css'
import AccessGate from '@/features/access/AccessGate'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AccessGate>
      <App />
    </AccessGate>
  </StrictMode>,
)
