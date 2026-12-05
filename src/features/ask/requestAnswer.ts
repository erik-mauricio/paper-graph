// Sends a question about the paper to the server (POST /api/ask) and returns the answer.
import type { AskAnswer, AskRequest } from '@shared/ask'
import { apiFetch } from '@/features/access/apiFetch'

export async function requestAnswer(request: AskRequest): Promise<AskAnswer> {
  const response = await apiFetch('/api/ask', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  })

  if (!response.ok) {
    const body = await response.json().catch(() => null)
    throw new Error(body?.error ?? `Server error (${response.status}).`)
  }

  return response.json()
}
