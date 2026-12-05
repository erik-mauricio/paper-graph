// A short message in the corner ("Backup restored", or what went wrong).
// Closes itself after a few seconds unless it's a "working on it" message.
import { useEffect, useRef } from 'react'

const SHOW_MS = 5000

export type Notice = {
  tone: 'info' | 'success' | 'error'
  message: string
  // Info notices stay until replaced, e.g. "Making the image…".
  busy?: boolean
}

type NoticeToastProps = {
  notice: Notice
  onDismiss: () => void
}

const TONE = {
  info: '',
  success: 'alert-success alert-soft',
  error: 'alert-error alert-soft',
}

// Give it a new `key` for each notice so the timer restarts.
function NoticeToast({ notice, onDismiss }: NoticeToastProps) {
  const dismiss = useRef(onDismiss)
  useEffect(() => {
    dismiss.current = onDismiss
  })
  useEffect(() => {
    if (notice.busy) return
    const timer = setTimeout(() => dismiss.current(), SHOW_MS)
    return () => clearTimeout(timer)
  }, [notice.busy])

  return (
    <div className="toast toast-center z-50 sm:toast-end">
      <div role={notice.tone === 'error' ? 'alert' : 'status'} className={`alert alert-horizontal py-2 shadow-lg ${TONE[notice.tone]}`}>
        {notice.busy && <span className="loading loading-spinner loading-sm" />}
        <span className="text-sm">{notice.message}</span>
        {!notice.busy && (
          <button type="button" className="btn btn-ghost btn-sm btn-circle" onClick={onDismiss}>
            <span className="sr-only">Dismiss</span>✕
          </button>
        )}
      </div>
    </div>
  )
}

export default NoticeToast
