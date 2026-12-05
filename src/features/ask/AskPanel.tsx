// The "Ask the paper" side panel: a conversation about the paper, where every
// answer comes with the passages it's based on. Opened from the navbar, the
// mobile dock, or "Explain this" on a node. Shown in ResultsPage's drawer.
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { MAX_QUESTION_LENGTH } from '@shared/ask'
import type { Source } from '@shared/graph'
import Quote from '@/components/Quote'
import SourceMeta from '@/components/SourceMeta'
import type { AskConversation, AskMessage } from './useAsk'

type AskPanelProps = {
  conversation: AskConversation
  open: boolean
  onClose: () => void
  // Shows a cited passage in the PDF. Missing when there's no PDF (sample).
  onShowInPdf?: (item: { source?: Source }) => void
}

// Starting points for a student who doesn't know what to ask yet.
const SUGGESTIONS = [
  'What is the main finding, in plain words?',
  'How was the study done?',
  'What should I be skeptical about?',
]

function AskPanel({ conversation, open, onClose, onShowInPdf }: AskPanelProps) {
  const { messages, busy, ask, retry, clear } = conversation
  const [draft, setDraft] = useState('')
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const endRef = useRef<HTMLDivElement>(null)

  // Ready to type as soon as the panel opens. The drawer slides in from hidden,
  // and a hidden field can't take focus, so keep trying for a few frames.
  useEffect(() => {
    if (!open) return
    let frame = 0
    let tries = 0
    const tryFocus = () => {
      const input = inputRef.current
      input?.focus()
      if (input && document.activeElement !== input && ++tries < 30) frame = requestAnimationFrame(tryFocus)
    }
    tryFocus()
    return () => cancelAnimationFrame(frame)
  }, [open])

  // Keep the newest message in view.
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [messages, open])

  // Escape closes the panel (an open dialog handles its own Escape).
  useEffect(() => {
    if (!open) return
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('dialog[open]')) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  function send(e?: FormEvent) {
    e?.preventDefault()
    if (busy || !draft.trim()) return
    void ask(draft)
    setDraft('')
  }

  // Enter sends; Shift+Enter starts a new line.
  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) send(e)
  }

  return (
    <aside aria-label="Ask the paper" className="flex h-full w-full flex-col bg-base-100 sm:w-[28rem]">
      <header className="flex items-center gap-2 border-b border-base-300 px-4 py-3">
        <h2 className="font-semibold">Ask the paper</h2>
        {messages.length > 0 && (
          <button type="button" className="btn btn-ghost btn-xs ml-auto" disabled={busy} onClick={clear}>
            Clear
          </button>
        )}
        <button
          type="button"
          className={`btn btn-ghost btn-sm btn-circle ${messages.length ? '' : 'ml-auto'}`}
          onClick={onClose}
        >
          <span className="sr-only">Close Ask the paper</span>✕
        </button>
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-4" aria-live="polite">
        {messages.length === 0 ? (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-base-content/70">
              Ask anything about this paper. Answers come only from its text, with the passages they're based on,
              so you can check them.
            </p>
            <div className="flex flex-col items-start gap-2">
              {SUGGESTIONS.map((question) => (
                <button key={question} type="button" className="btn btn-sm btn-soft" onClick={() => ask(question)}>
                  {question}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {messages.map((message) => (
              <Exchange key={message.id} message={message} onRetry={() => retry(message.id)} onShowInPdf={onShowInPdf} />
            ))}
          </div>
        )}
        <div ref={endRef} />
      </div>

      <form onSubmit={send} className="flex flex-col gap-2 border-t border-base-300 p-3">
        <div className="flex items-end gap-2">
          <textarea
            ref={inputRef}
            className="textarea textarea-sm min-h-0 flex-1 resize-none"
            rows={2}
            maxLength={MAX_QUESTION_LENGTH}
            placeholder="Ask a question about the paper…"
            aria-label="Your question"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKeyDown}
          />
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy || !draft.trim()}>
            Ask
          </button>
        </div>
        <p className="text-xs text-base-content/60">AI answers can be wrong. Check the passages they cite.</p>
      </form>
    </aside>
  )
}

// One question and its answer (or a spinner, or what went wrong).
function Exchange({
  message,
  onRetry,
  onShowInPdf,
}: {
  message: AskMessage
  onRetry: () => void
  onShowInPdf?: (item: { source?: Source }) => void
}) {
  return (
    <>
      <div className="chat chat-end">
        {message.focus && (
          <div className="chat-header line-clamp-2 max-w-[90%] text-right text-xs text-base-content/60">
            About {message.focus.label}: {message.focus.text}
          </div>
        )}
        <div className="chat-bubble chat-bubble-primary text-sm">{message.question}</div>
      </div>

      <div className="chat chat-start">
        {message.status === 'loading' && (
          <div className="chat-bubble">
            <span className="loading loading-dots loading-sm" aria-label="Thinking" />
          </div>
        )}

        {message.status === 'error' && (
          <div className="chat-bubble chat-bubble-error flex flex-col items-start gap-2 text-sm">
            <span role="alert">{message.error}</span>
            <button type="button" className="btn btn-xs" onClick={onRetry}>
              Try again
            </button>
          </div>
        )}

        {message.status === 'done' && (
          <div className="chat-bubble flex flex-col gap-3 text-sm">
            <p className="leading-relaxed whitespace-pre-line">{message.answer}</p>
            {message.citations.length > 0 && (
              <div className="flex flex-col gap-2 border-t border-base-content/10 pt-2">
                <span className="text-xs font-semibold tracking-wide text-base-content/60 uppercase">From the paper</span>
                {message.citations.map((source, i) => (
                  <div key={i} className="flex flex-col gap-1">
                    <Quote text={source.quote} />
                    <SourceMeta node={{ source }} onShowInPdf={onShowInPdf} />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </>
  )
}

export default AskPanel
