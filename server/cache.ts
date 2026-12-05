// Saves finished graphs in server/.cache/, one JSON file per paper, keyed by a
// hash of the page text and PROMPT_VERSION. Related-work lookups are saved there
// too, for a week, and answers to questions about a paper. Used by app.ts.
// Turned off on Vercel (see CACHE_ON).
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { PageText, PaperGraph } from '../shared/graph.ts'
import type { AskAnswer, AskRequest } from '../shared/ask.ts'
import type { RelatedRequest, RelatedWork } from '../shared/related.ts'
import { ASK_PROMPT_VERSION } from './ask/prompt.ts'
import { PROMPT_VERSION } from './extraction/prompt.ts'

// Finished graphs are saved here, one JSON file per paper, so the same paper
// never costs a second API call.
const CACHE_DIR = join(import.meta.dirname, '.cache')

// Off on Vercel, where functions can't keep files. The cache is mostly a help
// while developing, so nothing else changes without it.
const CACHE_ON = !process.env.VERCEL

export type CacheEntry = {
  graph: PaperGraph
  model: string
  createdAt: string
}

// Same paper text + same prompt version = same key.
export function cacheKey(pages: PageText[]): string {
  return createHash('sha256')
    .update(`v${PROMPT_VERSION}\n${JSON.stringify(pages)}`)
    .digest('hex')
}

export async function readCache(key: string): Promise<CacheEntry | null> {
  if (!CACHE_ON) return null
  try {
    return JSON.parse(await readFile(join(CACHE_DIR, `${key}.json`), 'utf8'))
  } catch {
    return null
  }
}

export async function writeCache(key: string, entry: CacheEntry): Promise<void> {
  if (!CACHE_ON) return
  try {
    await mkdir(CACHE_DIR, { recursive: true })
    await writeFile(join(CACHE_DIR, `${key}.json`), JSON.stringify(entry, null, 2))
  } catch (error) {
    // A failed cache write shouldn't fail the request.
    console.warn('Could not write cache:', error)
  }
}

// ---- Related work (Semantic Scholar results), cached the same way ----

export type RelatedCacheEntry = {
  related: RelatedWork
  createdAt: string
}

// Results older than this are fetched again, since new papers and citations appear.
const RELATED_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000

export function relatedCacheKey(request: RelatedRequest): string {
  return (
    'related-' +
    createHash('sha256')
      .update(JSON.stringify([request.title, request.firstPage, request.topic ?? '']))
      .digest('hex')
  )
}

export async function readRelatedCache(key: string): Promise<RelatedWork | null> {
  if (!CACHE_ON) return null
  try {
    const entry: RelatedCacheEntry = JSON.parse(await readFile(join(CACHE_DIR, `${key}.json`), 'utf8'))
    if (Date.now() - new Date(entry.createdAt).getTime() > RELATED_MAX_AGE_MS) return null
    return entry.related
  } catch {
    return null
  }
}

export async function writeRelatedCache(key: string, related: RelatedWork): Promise<void> {
  if (!CACHE_ON) return
  try {
    await mkdir(CACHE_DIR, { recursive: true })
    const entry: RelatedCacheEntry = { related, createdAt: new Date().toISOString() }
    await writeFile(join(CACHE_DIR, `${key}.json`), JSON.stringify(entry, null, 2))
  } catch (error) {
    console.warn('Could not write cache:', error)
  }
}

// ---- Answers to questions about a paper ----

// Same paper, question, focus, and earlier turns (and prompt version) = same answer.
export function askCacheKey(request: AskRequest): string {
  return (
    'ask-' +
    createHash('sha256')
      .update(`v${ASK_PROMPT_VERSION}\n${JSON.stringify([request.pages, request.question, request.focus ?? null, request.history ?? []])}`)
      .digest('hex')
  )
}

export async function readAskCache(key: string): Promise<AskAnswer | null> {
  if (!CACHE_ON) return null
  try {
    return JSON.parse(await readFile(join(CACHE_DIR, `${key}.json`), 'utf8')).answer
  } catch {
    return null
  }
}

export async function writeAskCache(key: string, answer: AskAnswer): Promise<void> {
  if (!CACHE_ON) return
  try {
    await mkdir(CACHE_DIR, { recursive: true })
    await writeFile(join(CACHE_DIR, `${key}.json`), JSON.stringify({ answer, createdAt: new Date().toISOString() }, null, 2))
  } catch (error) {
    console.warn('Could not write cache:', error)
  }
}
