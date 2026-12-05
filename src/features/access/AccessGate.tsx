// Asks for the shared access code before showing the app, when the server
// requires one (ACCESS_CODE, server/access.ts). Otherwise it shows the app
// straight away. Wraps <App> in app/main.tsx.
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import AppNavbar from '@/app/AppNavbar'
import { getAccessCode, hasAccess, setAccessCode } from './apiFetch'

type Status = 'checking' | 'open' | 'locked'

function AccessGate({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('checking')
  const [code, setCode] = useState(getAccessCode)
  const [wrong, setWrong] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let live = true
    hasAccess().then((ok) => live && setStatus(ok ? 'open' : 'locked'))
    return () => {
      live = false
    }
  }, [])

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setAccessCode(code.trim())
    const ok = await hasAccess()
    setBusy(false)
    setWrong(!ok)
    if (ok) setStatus('open')
  }

  if (status === 'open') return children
  // Usually a split second; nothing to show yet.
  if (status === 'checking') return <div className="min-h-dvh bg-base-200" />

  return (
    <div className="flex min-h-dvh flex-col bg-base-200">
      <AppNavbar />
      <main className="hero flex-1">
        <div className="hero-content w-full">
          <form className="card card-border w-full max-w-sm bg-base-100 shadow-lg" onSubmit={submit}>
            <div className="card-body gap-4">
              <h1 className="card-title text-2xl">Enter your access code</h1>
              <fieldset className="fieldset">
                <legend className="fieldset-legend" id="access-label">
                  Access code
                </legend>
                <input
                  type="password"
                  className={`input w-full ${wrong ? 'input-error' : ''}`}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  autoComplete="off"
                  autoFocus
                  required
                  aria-invalid={wrong}
                  aria-labelledby="access-label"
                  aria-describedby="access-help"
                />
                <p id="access-help" className={`label whitespace-normal ${wrong ? 'text-error' : ''}`} role={wrong ? 'alert' : undefined}>
                  {wrong ? "That code didn't work. Check it and try again." : 'You were given this code to use PaperGraph.'}
                </p>
              </fieldset>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy && <span className="loading loading-spinner loading-sm" />}
                Continue
              </button>
            </div>
          </form>
        </div>
      </main>
    </div>
  )
}

export default AccessGate
