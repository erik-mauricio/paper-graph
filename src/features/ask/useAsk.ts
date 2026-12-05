// The conversation in the Ask panel for one paper: questions, answers, and the
// passages each answer cites (checked against the paper's text, like the
// graph's quotes). Answered questions are saved in this browser per paper.
// Created in pages/ResultsPage.tsx.
import { useEffect, useRef, useState } from 'react'
import { MAX_HISTORY, type AskFocus, type AskTurn } from '@shared/ask'
import type { PageText, Source } from '@shared/graph'
import { askKey } from '@/features/library/paperId'
import { verifySource } from '@/features/upload/verifyQuotes'
import { requestAnswer } from './requestAnswer'

export type AskMessage = {
  id: string
  question: string
  // What the question is about, for "Explain this".
  focus?: AskFocus
} & (
  | { status: 'loading' }
  | { status: 'done'; answer: string; citations: Source[] }
  | { status: 'error'; error: string }
)

// Only answered questions are kept; one still loading or failed is dropped on reload.
type DoneMessage = Extract<AskMessage, { status: 'done' }>

const isDone = (m: AskMessage): m is DoneMessage => m.status === 'done'

function load(key: string): AskMessage[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((m) => m?.status === 'done' && typeof m.answer === 'string') : []
  } catch {
    return []
  }
}

export function useAsk(paperId: string, pages: PageText[]) {
  const key = askKey(paperId)
  const [messages, setMessages] = useState<AskMessage[]>(() => load(key))
  // Answers that arrive after the conversation was cleared are dropped.
  const generation = useRef(0)

  useEffect(() => {
    try {
      const done = messages.filter(isDone)
      if (done.length) localStorage.setItem(key, JSON.stringify(done))
      else localStorage.removeItem(key)
    } catch {
      // Storage blocked or full: the conversation still works for this visit.
    }
  }, [key, messages])

  function update(id: string, next: AskMessage) {
    setMessages((all) => all.map((m) => (m.id === id ? next : m)))
  }

  async function ask(question: string, focus?: AskFocus) {
    const text = question.trim()
    if (!text || pages.length === 0) return
    const id = crypto.randomUUID()
    const started = generation.current
    // The last few answered turns, so a follow-up like "why?" makes sense.
    const history: AskTurn[] = messages
      .filter(isDone)
      .slice(-MAX_HISTORY)
      .map((m) => ({ question: m.question, answer: m.answer }))

    setMessages((all) => [...all, { id, question: text, focus, status: 'loading' }])
    try {
      const result = await requestAnswer({ pages, question: text, focus, history })
      if (generation.current !== started) return
      const citations = result.citations.map((source) => verifySource(source, pages))
      update(id, { id, question: text, focus, status: 'done', answer: result.answer, citations })
    } catch (e) {
      if (generation.current !== started) return
      const error = e instanceof Error ? e.message : "Couldn't get an answer."
      update(id, { id, question: text, focus, status: 'error', error })
    }
  }

  // Asks a failed question again (it moves to the end of the conversation).
  function retry(id: string) {
    const failed = messages.find((m) => m.id === id)
    if (!failed) return
    setMessages((all) => all.filter((m) => m.id !== id))
    void ask(failed.question, failed.focus)
  }

  function clear() {
    generation.current++
    setMessages([])
  }

  return {
    messages,
    busy: messages.some((m) => m.status === 'loading'),
    // False when there's no paper text to ask about.
    available: pages.length > 0,
    ask,
    retry,
    clear,
  }
}

export type AskConversation = ReturnType<typeof useAsk>
