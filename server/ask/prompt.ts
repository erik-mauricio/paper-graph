// The instructions and JSON schema for answering a question about the paper,
// plus checks for the request and the model's answer. Used by ask.ts, and
// ../cache.ts (ASK_PROMPT_VERSION). Bump ASK_PROMPT_VERSION when they change.
import type { AskAnswer, AskFocus, AskRequest, AskTurn } from '../../shared/ask.ts'
import { MAX_GAP_LENGTH, MAX_HISTORY, MAX_QUESTION_LENGTH } from '../../shared/ask.ts'
import type { NodeType, PageText } from '../../shared/graph.ts'
import { BadOutputError, toSource } from '../../shared/validateGraph.ts'

// Bump this whenever INSTRUCTIONS change, so cached answers from the old prompt are not reused.
export const ASK_PROMPT_VERSION = 2

const NODE_TYPES: NodeType[] = ['claim', 'evidence', 'method', 'note']

// At most this many citations are kept from an answer.
const MAX_CITATIONS = 3
// Earlier answers are cut to this length in the prompt; enough for follow-ups.
const HISTORY_ANSWER_CHARS = 1500

const INSTRUCTIONS = `
You are helping a student understand a research paper. Answer their question using only
the paper text below.

Rules:
- "answer": plain text, no Markdown. One to three short paragraphs, under 200 words.
  Use plain words and explain any jargon you use.
- Base the answer on what the paper says. If the paper doesn't answer the question, say
  so plainly and say what it does cover. You may define a general term the paper uses
  without defining it; say that the definition is not from the paper.
- "citations": 1 to 3 passages that back up your answer, each copied WORD FOR WORD from
  the paper text (one or two sentences), with the page number it appears on. Leave it
  empty only if the paper doesn't address the question.
`.trim()

const sourceSchema = {
  type: 'object',
  properties: { page: { type: 'integer' }, quote: { type: 'string' } },
  required: ['page', 'quote'],
  additionalProperties: false,
}

export const askSchema = {
  type: 'object',
  properties: {
    answer: { type: 'string' },
    citations: { type: 'array', items: sourceSchema },
  },
  required: ['answer', 'citations'],
  additionalProperties: false,
}

function focusText(focus: AskFocus): string {
  const quote = focus.source ? `\nIts quote from the paper (page ${focus.source.page}): "${focus.source.quote}"` : ''
  const gap = focus.gap ? `\nThe map flags that this quote only partly backs that text: ${focus.gap}` : ''
  return `The student is looking at this part of the paper's argument, from a map of its claims and evidence:\n${focus.label}: ${focus.text}${quote}${gap}`
}

function historyText(history: AskTurn[]): string {
  const turns = history.map(
    (turn) => `Student: ${turn.question}\nYou: ${turn.answer.slice(0, HISTORY_ANSWER_CHARS)}`,
  )
  return `Earlier in this conversation:\n\n${turns.join('\n\n')}`
}

// Builds the full prompt: instructions, what the student is looking at, the
// conversation so far, the question, then the paper's text page by page.
export function buildAskPrompt(request: AskRequest, pages: PageText[]): string {
  const parts = [INSTRUCTIONS]
  if (request.focus) parts.push(focusText(request.focus))
  if (request.history?.length) parts.push(historyText(request.history))
  parts.push(`QUESTION: ${request.question}`)
  parts.push(`PAPER TEXT:\n\n${pages.map((p) => `--- Page ${p.page} ---\n${p.text}`).join('\n\n')}`)
  return parts.join('\n\n')
}

// Checks the model's parsed answer. Throws BadOutputError when there's no answer text.
export function readAnswer(raw: unknown): AskAnswer {
  const value = raw as { answer?: unknown; citations?: unknown } | null
  const answer = typeof value?.answer === 'string' ? value.answer.trim() : ''
  if (!answer) throw new BadOutputError('no answer text')

  const citations = (Array.isArray(value?.citations) ? value.citations : [])
    .map(toSource)
    .filter((source) => source !== null)
    .slice(0, MAX_CITATIONS)
  return { answer, citations }
}

// Checks a request body. Returns the request, or what's wrong with it.
export function parseAskRequest(body: unknown): AskRequest | string {
  const value = (body ?? {}) as Record<string, unknown>
  const pages = value.pages
  if (
    !Array.isArray(pages) ||
    pages.length === 0 ||
    !pages.every((p) => typeof p?.page === 'number' && typeof p?.text === 'string')
  ) {
    return 'Request must include the paper pages.'
  }

  const question = typeof value.question === 'string' ? value.question.trim() : ''
  if (!question) return 'Request must include a question.'
  if (question.length > MAX_QUESTION_LENGTH) return `Questions can be at most ${MAX_QUESTION_LENGTH} characters.`

  const request: AskRequest = { pages: pages as PageText[], question }

  const focus = value.focus as Partial<AskFocus> | undefined
  if (focus && typeof focus.text === 'string' && typeof focus.label === 'string' && NODE_TYPES.includes(focus.type!)) {
    const source = toSource(focus.source)
    const gap = typeof focus.gap === 'string' ? focus.gap.trim().slice(0, MAX_GAP_LENGTH) : ''
    request.focus = { type: focus.type!, label: focus.label, text: focus.text, ...(source && { source }), ...(gap && { gap }) }
  }

  if (Array.isArray(value.history)) {
    request.history = value.history
      .filter((t): t is AskTurn => typeof t?.question === 'string' && typeof t?.answer === 'string')
      .slice(-MAX_HISTORY)
  }

  return request
}

