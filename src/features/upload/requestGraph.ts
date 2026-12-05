// Sends the paper's page text to the server (POST /api/extract) and returns the graph.
import type { PageText, PaperGraph } from '@shared/graph'
import { apiFetch } from '@/features/access/apiFetch'

// Sends the paper's text to our server, which asks Gemini for the graph.
// Aborting `signal` (the loading page's Cancel) stops waiting for it.
export async function requestGraph(pages: PageText[], signal?: AbortSignal): Promise<PaperGraph> {
  // Dev: open the app with ?fresh to skip the server's cache and call the model again.
  const fresh = new URLSearchParams(window.location.search).has('fresh')
  const response = await apiFetch(`/api/extract${fresh ? '?fresh=1' : ''}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pages }),
    signal,
  })

  if (!response.ok) {
    const body = await response.json().catch(() => null)
    throw new Error(body?.error ?? `Server error (${response.status}).`)
  }

  return response.json()
}
