// The papers this browser has opened, kept in IndexedDB so they survive a
// refresh and can be reopened from the landing page without another API call.
// Each paper keeps its PDF, page text, and the checked AI graph; the user's
// edits and highlights stay in localStorage under the same id (paperId.ts).
//
// Two stores: `meta` holds the small rows the Recent papers list shows, so
// listing never reads the PDFs; `papers` holds the PDFs and graphs.
import type { PageText, PaperGraph } from '@shared/graph'
import { annotationsKey, askKey, graphKey } from './paperId'

const DB_NAME = 'papergraph'
const DB_VERSION = 1
const META = 'meta'
const PAPERS = 'papers'

// Older papers are removed once there are more than this.
export const MAX_PAPERS = 20

// One row in the Recent papers list.
export type PaperMeta = {
  id: string
  title: string
  fileName: string
  // When the paper was last opened (ms since epoch). The list is newest first.
  openedAt: number
}

type StoredPaper = {
  id: string
  // A File keeps its name and date through IndexedDB.
  pdf: Blob
  fileName: string
  pages: PageText[]
  graph: PaperGraph
}

// A paper ready to show again.
export type SavedPaper = {
  id: string
  file: File
  pages: PageText[]
  graph: PaperGraph
}

// Wraps an IndexedDB request in a promise.
function done<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

// Resolves when a transaction is written, so callers know the data is saved.
function committed(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'))
  })
}

let opening: Promise<IDBDatabase> | null = null

function openDb(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(META)) db.createObjectStore(META, { keyPath: 'id' })
      if (!db.objectStoreNames.contains(PAPERS)) db.createObjectStore(PAPERS, { keyPath: 'id' })
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  }).catch((error) => {
    // Let a later call try again (e.g. after the user allows storage).
    opening = null
    throw error
  })
  return opening
}

// Asks the browser not to clear saved papers when space runs low. Best effort.
let askedToPersist = false
function persistStorage() {
  if (askedToPersist) return
  askedToPersist = true
  navigator.storage?.persist?.().catch(() => {})
}

// Saves (or replaces) a paper and marks it as just opened. Drops the oldest
// papers beyond MAX_PAPERS.
export async function savePaper(paper: SavedPaper): Promise<void> {
  const db = await openDb()
  const tx = db.transaction([META, PAPERS], 'readwrite')
  const meta: PaperMeta = { id: paper.id, title: paper.graph.title, fileName: paper.file.name, openedAt: Date.now() }
  const stored: StoredPaper = { id: paper.id, pdf: paper.file, fileName: paper.file.name, pages: paper.pages, graph: paper.graph }
  tx.objectStore(META).put(meta)
  tx.objectStore(PAPERS).put(stored)
  await committed(tx)
  persistStorage()

  const extra = (await listPapers()).slice(MAX_PAPERS)
  for (const old of extra) await deletePaper(old.id)
}

// The saved papers, most recently opened first.
export async function listPapers(): Promise<PaperMeta[]> {
  const db = await openDb()
  const rows = await done<PaperMeta[]>(db.transaction(META).objectStore(META).getAll())
  return rows.sort((a, b) => b.openedAt - a.openedAt)
}

// Loads a saved paper and moves it to the top of the list. Null if it isn't saved.
export async function loadPaper(id: string): Promise<SavedPaper | null> {
  const db = await openDb()
  const tx = db.transaction([META, PAPERS], 'readwrite')
  const [stored, meta] = await Promise.all([
    done<StoredPaper | undefined>(tx.objectStore(PAPERS).get(id)),
    done<PaperMeta | undefined>(tx.objectStore(META).get(id)),
  ])
  if (!stored) return null
  if (meta) tx.objectStore(META).put({ ...meta, openedAt: Date.now() })
  await committed(tx)

  const file =
    stored.pdf instanceof File
      ? stored.pdf
      : new File([stored.pdf], stored.fileName, { type: 'application/pdf' })
  return { id, file, pages: stored.pages, graph: stored.graph }
}

// Removes a paper, its graph edits, highlights, and questions from this browser.
export async function deletePaper(id: string): Promise<void> {
  const db = await openDb()
  const tx = db.transaction([META, PAPERS], 'readwrite')
  tx.objectStore(META).delete(id)
  tx.objectStore(PAPERS).delete(id)
  await committed(tx)

  try {
    localStorage.removeItem(graphKey(id))
    localStorage.removeItem(annotationsKey(id))
    localStorage.removeItem(askKey(id))
  } catch {
    // Storage blocked: nothing was saved there anyway.
  }
}

// The id in a link like #paper=<id>, which reopens that paper on load.
export function paperIdFromHash(hash: string): string | null {
  return /^#paper=([0-9a-f]{16})$/.exec(hash)?.[1] ?? null
}
