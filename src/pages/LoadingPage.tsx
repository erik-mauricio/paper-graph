// Progress while a paper is processed: reading, extracting, checking, with the
// time so far and a Cancel button. Also OpeningPage, shown while a saved paper reopens.
import { useEffect, useState } from 'react'
import AppNavbar from '@/app/AppNavbar'

export type LoadingStage = 'reading' | 'extracting' | 'checking'

const STAGES: { id: LoadingStage; label: string }[] = [
  { id: 'reading', label: 'Reading the PDF' },
  { id: 'extracting', label: 'Finding claims & evidence' },
  { id: 'checking', label: 'Checking quotes against the paper' },
]

type LoadingPageProps = {
  fileName: string
  stage: LoadingStage
  // Stops processing and goes back to the upload page.
  onCancel: () => void
}

// Seconds since the page appeared, ticking once a second.
function useElapsedSeconds(): number {
  const [started] = useState(() => Date.now())
  const [now, setNow] = useState(started)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  return Math.floor((now - started) / 1000)
}

// "45 s", "1 min 5 s".
function formatElapsed(seconds: number): string {
  return seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${seconds % 60} s`
}

function LoadingPage({ fileName, stage, onCancel }: LoadingPageProps) {
  const current = STAGES.findIndex((s) => s.id === stage)
  const elapsed = useElapsedSeconds()

  return (
    <div className="flex min-h-dvh flex-col bg-base-200">
      <AppNavbar />

      <main className="hero flex-1">
        <div className="hero-content w-full">
          <div className="card card-border w-full max-w-md bg-base-100 shadow-lg">
            <div className="card-body gap-4">
              <div>
                <h1 className="card-title text-2xl">Analyzing your paper</h1>
                <p className="truncate text-sm text-base-content/60">{fileName}</p>
              </div>

              <ul className="steps steps-vertical" aria-live="polite">
                {STAGES.map((s, i) => (
                  <li
                    key={s.id}
                    className={`step ${i <= current ? 'step-primary' : ''}`}
                    data-content={i < current ? '✓' : undefined}
                    aria-current={i === current ? 'step' : undefined}
                  >
                    <span className="flex items-center gap-2">
                      <span className={i > current ? 'text-base-content/60' : ''}>
                        {s.label}
                      </span>
                      {i === current && (
                        <span className="loading loading-dots loading-sm text-primary" />
                      )}
                    </span>
                  </li>
                ))}
              </ul>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-base-content/60">
                  This can take a minute for long papers.{' '}
                  <span className="whitespace-nowrap tabular-nums">
                    ({formatElapsed(elapsed)})
                  </span>
                </p>
                <button type="button" className="btn btn-ghost btn-sm" onClick={onCancel}>
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}

export default LoadingPage

// Shown for a moment while a saved paper reopens (after a refresh).
export function OpeningPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-base-200">
      <AppNavbar />
      <main className="hero flex-1">
        <div className="hero-content flex-col gap-3">
          <span className="loading loading-spinner loading-md text-primary" />
          <p className="text-sm text-base-content/60" role="status">
            Opening your paper…
          </p>
        </div>
      </main>
    </div>
  )
}
