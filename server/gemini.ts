// Calls Gemini for a JSON answer that follows a schema. Tries each model in
// turn, retries busy ones with backoff, and skips a model whose answer isn't
// usable (empty, not JSON, or rejected by the caller's `read`). Shared by
// extraction/gemini.ts (the graph) and ask/ask.ts (questions about the paper).
import { GoogleGenAI } from '@google/genai'
import { BadOutputError } from '../shared/validateGraph.ts'

// Free-tier models to try, in order. If one is busy, the next one is used.
// Set GEMINI_MODEL in .env to try a specific model first.
const MODELS = [
  process.env.GEMINI_MODEL,
  'gemini-3.6-flash',
  'gemini-3.5-flash-lite',
].filter((model): model is string => Boolean(model))

// Each model gets this many tries (1 + retries) before moving to the next one.
const ATTEMPTS_PER_MODEL = 3
const BACKOFF_MS = [1000, 3000]
const MAX_WAIT_MS = 10_000

// Dev-only: SIMULATE_BUSY=1 makes every Gemini call fail as "busy" to test the fallbacks.
const SIMULATE_BUSY = process.env.SIMULATE_BUSY === '1'

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })

export type Generated<T> = {
  value: T
  model: string
}

type GenerateOptions<T> = {
  prompt: string
  // The JSON schema the answer must follow.
  schema: object
  // Turns the parsed JSON into the result. Throws BadOutputError if it's unusable.
  read: (raw: unknown) => T
  // Names the call in the log, e.g. "12 pages" or "ask".
  label: string
}

// Busy (503) or rate-limited (429) errors are worth retrying.
function isBusyError(error: unknown): boolean {
  const status = (error as { status?: number })?.status
  return status === 503 || status === 429
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

// How long to wait before retry number `attempt` (0-based). A 429 from Gemini
// may say how long to wait ("retryDelay": "12s"); otherwise back off with jitter.
function retryWait(error: unknown, attempt: number): number {
  const message = error instanceof Error ? error.message : ''
  const suggested = message.match(/"retryDelay":\s*"(\d+(?:\.\d+)?)s"/)
  if (suggested) return Math.min(Number(suggested[1]) * 1000, MAX_WAIT_MS)

  const base = BACKOFF_MS[Math.min(attempt, BACKOFF_MS.length - 1)]
  return base + Math.random() * 500
}

async function callGemini(model: string, prompt: string, schema: object) {
  if (SIMULATE_BUSY) {
    throw Object.assign(new Error('Simulated busy model'), { status: 503 })
  }

  return ai.models.generateContent({
    model,
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseJsonSchema: schema,
    },
  })
}

// The model's answer as parsed JSON. Throws BadOutputError when it's empty or isn't JSON.
function parseAnswer(text: string | undefined): unknown {
  if (!text) throw new BadOutputError('empty response')
  try {
    return JSON.parse(text)
  } catch {
    throw new BadOutputError('not valid JSON')
  }
}

// Asks each model in turn for an answer `read` accepts.
export async function generateJson<T>({ prompt, schema, read, label }: GenerateOptions<T>): Promise<Generated<T>> {
  let lastError: unknown

  for (const model of MODELS) {
    for (let attempt = 0; attempt < ATTEMPTS_PER_MODEL; attempt++) {
      try {
        const response = await callGemini(model, prompt, schema)
        const usage = response.usageMetadata
        console.log(
          `[gemini] ${model} · ${label} · tokens: prompt ${usage?.promptTokenCount ?? '?'}, ` +
            `output ${usage?.candidatesTokenCount ?? '?'}, thinking ${usage?.thoughtsTokenCount ?? 0}, ` +
            `total ${usage?.totalTokenCount ?? '?'}`,
        )

        return { value: read(parseAnswer(response.text)), model }
      } catch (error) {
        // An unusable answer won't get better by asking the same model again.
        if (error instanceof BadOutputError) {
          console.warn(`[gemini] ${model} returned unusable output (${error.reason}), trying next model.`)
          lastError = error
          break
        }
        if (!isBusyError(error)) throw error
        lastError = error

        if (attempt < ATTEMPTS_PER_MODEL - 1) {
          const wait = retryWait(error, attempt)
          console.warn(`[gemini] ${model} is busy (try ${attempt + 1}), retrying in ${(wait / 1000).toFixed(1)}s...`)
          await sleep(wait)
        } else {
          console.warn(`[gemini] ${model} is still busy, moving on.`)
        }
      }
    }
  }

  throw lastError
}
