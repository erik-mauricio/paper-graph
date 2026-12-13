// The API (Express). POST /api/extract turns a paper's page text into a
// claims-and-evidence graph; POST /api/related finds related work on Semantic
// Scholar; POST /api/ask answers a question about the paper (turned off for
// now: ASK_ENABLED in shared/ask.ts). All are served
// from the cache when possible (cache.ts; off on Vercel). If ACCESS_CODE is
// set, every route needs it (access.ts). Run locally by index.ts, on Vercel
// by vercel.ts.
import express from 'express'
import { checkAccess } from './access.ts'
import { askPaper } from './ask/ask.ts'
import { parseAskRequest } from './ask/prompt.ts'
import {
  askCacheKey,
  cacheKey,
  readAskCache,
  readCache,
  readRelatedCache,
  relatedCacheKey,
  writeAskCache,
  writeCache,
  writeRelatedCache,
} from './cache.ts'
import { extractGraph } from './extraction/gemini.ts'
import { findRelatedWork, RelatedBusyError } from './related/semanticScholar.ts'
import { ASK_ENABLED } from '../shared/ask.ts'
import { validateGraph } from '../shared/validateGraph.ts'

// Turns Gemini errors into messages a user can understand.
function friendlyError(error: unknown): string {
  const status = (error as { status?: number })?.status

  if (status === 503) return 'The AI model is busy right now. Please try again in a minute.'
  if (status === 429) return 'Too many requests to the AI model. Please wait a bit and try again.'
  if (status === 400) return 'The AI model could not process this paper.'
  if (status === 401 || status === 403) return 'The Gemini API key was rejected. Check the GEMINI_API_KEY setting.'

  return error instanceof Error ? error.message : 'Extraction failed.'
}

export const app = express()
// Checked before the body is read, so a request without the code costs nothing.
app.use('/api', checkAccess)
app.use(express.json({ limit: '10mb' }))

// Lets the app ask whether it has the right access code (or needs none).
app.get('/api/access', (_req, res) => {
  res.status(204).end()
})

app.post('/api/extract', async (req, res) => {
  const pages = req.body?.pages

  if (!Array.isArray(pages) || pages.length === 0) {
    res.status(400).json({ error: 'Request must include the paper pages.' })
    return
  }

  // Same paper (and prompt version) as before? Serve the saved graph for free.
  // ?fresh=1 skips the lookup and always calls the model.
  const key = cacheKey(pages)
  if (req.query.fresh !== '1') {
    const cached = await readCache(key)
    if (cached) {
      // Entries from before validateGraph existed get the same check; one
      // that fails it is treated as a miss and made again.
      try {
        const graph = validateGraph(cached.graph)
        console.log(`[cache] hit ${key.slice(0, 12)} (${cached.model})`)
        res.json(graph)
        return
      } catch {
        console.warn(`[cache] ${key.slice(0, 12)} is unusable, extracting again`)
      }
    }
  }

  try {
    const { graph, model } = await extractGraph(pages)
    await writeCache(key, { graph, model, createdAt: new Date().toISOString() })
    res.json(graph)
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: friendlyError(error) })
  }
})

// Finds reviews, the papers it builds on, and similar papers for the paper being read.
// Body: { title, firstPage, topic? } (RelatedRequest).
app.post('/api/related', async (req, res) => {
  const { title, firstPage, topic } = req.body ?? {}
  if (typeof title !== 'string' || typeof firstPage !== 'string') {
    res.status(400).json({ error: 'Request must include the paper title and first page.' })
    return
  }
  const request = { title, firstPage: firstPage.slice(0, 5000), topic: typeof topic === 'string' ? topic : undefined }

  const key = relatedCacheKey(request)
  const cached = await readRelatedCache(key)
  if (cached) {
    res.json(cached)
    return
  }

  try {
    const related = await findRelatedWork(request)
    console.log(
      `[related] ${related.match ? `matched by ${related.match.how}` : 'no match'} · ` +
        `${related.reviews.length} reviews, ${related.buildsOn.length} builds-on, ${related.similar.length} similar`,
    )
    await writeRelatedCache(key, related)
    res.json(related)
  } catch (error) {
    console.error(error)
    const busy = error instanceof RelatedBusyError
    res.status(busy ? 503 : 502).json({
      error: busy
        ? 'Semantic Scholar is busy right now. Try again in a minute.'
        : "Couldn't reach Semantic Scholar to look up related papers.",
    })
  }
})

// Answers a student's question from the paper's text, citing passages.
// Body: AskRequest (shared/ask.ts).
app.post('/api/ask', async (req, res) => {
  if (!ASK_ENABLED) {
    res.status(404).json({ error: 'Ask the paper is turned off.' })
    return
  }

  const request = parseAskRequest(req.body)
  if (typeof request === 'string') {
    res.status(400).json({ error: request })
    return
  }

  const key = askCacheKey(request)
  const cached = await readAskCache(key)
  if (cached) {
    res.json(cached)
    return
  }

  try {
    const answer = await askPaper(request)
    await writeAskCache(key, answer)
    res.json(answer)
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: friendlyError(error) })
  }
})
