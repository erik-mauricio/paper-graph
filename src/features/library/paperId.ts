// A paper's id: a hash of the PDF's bytes. The user's graph edits and PDF
// highlights are saved in localStorage under it, so they stay with the paper
// even if the file is renamed or downloaded again. Worked out in app/App.tsx.

// The first 16 hex characters of the file's SHA-256: plenty to tell papers apart.
export async function computePaperId(file: File): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
  return [...new Uint8Array(digest).slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

// Where the user's edits to the graph are saved.
export const graphKey = (id: string) => `graph:${id}`

// Where the user's PDF highlights, notes, and groups are saved.
export const annotationsKey = (id: string) => `annotations:${id}`

// Where the user's questions about the paper and their answers are saved.
export const askKey = (id: string) => `ask:${id}`

// Saves used to be keyed by the file's name, size, and date instead of its
// contents. Moves a save kept under the old key to the new one, so nothing made
// before the switch is lost. A save already under the new key wins.
export function adoptOldSaves(file: File, id: string, storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> = localStorage) {
  const old = `${file.name}:${file.size}:${file.lastModified}`
  const moves = [
    [`graph:${old}`, graphKey(id)],
    [`annotations:${old}`, annotationsKey(id)],
  ]

  for (const [from, to] of moves) {
    try {
      const saved = storage.getItem(from)
      if (saved === null || storage.getItem(to) !== null) continue
      storage.setItem(to, saved)
      storage.removeItem(from)
    } catch {
      // Storage blocked: there's nothing to move, and edits start fresh.
    }
  }
}
