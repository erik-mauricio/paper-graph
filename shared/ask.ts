// Types for asking questions about the paper ("Ask the paper" and "Explain
// this"). Shared by the server (server/ask/) and the app (src/features/ask/).
import type { NodeType, PageText, Source } from './graph.ts'

// Ask the paper is off for now. Set to true to bring it back (the UI and /api/ask).
export const ASK_ENABLED = false

// The part of the paper the question is about, e.g. the node "Explain this"
// was clicked on.
export type AskFocus = {
  type: NodeType
  // "Claim 1a", "Evidence", ...
  label: string
  text: string
  source?: Source
  // When the map flags the quote as only partly backing the text: what's missing.
  gap?: string
}

// An earlier question and its answer, so follow-ups ("why?") make sense.
export type AskTurn = {
  question: string
  answer: string
}

// What the app sends to POST /api/ask.
export type AskRequest = {
  pages: PageText[]
  question: string
  focus?: AskFocus
  history?: AskTurn[]
}

// The answer: plain text, plus word-for-word passages from the paper that back it.
export type AskAnswer = {
  answer: string
  citations: Source[]
}

// Limits the server enforces (the app keeps to them too).
export const MAX_QUESTION_LENGTH = 1000
export const MAX_HISTORY = 3
export const MAX_GAP_LENGTH = 300
