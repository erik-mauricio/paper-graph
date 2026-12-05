// The landing page's list of papers saved in this browser (library.ts): click
// one to reopen it with no upload or API call, or remove it. Hidden when empty.
import { useEffect, useState } from 'react'
import ConfirmModal from '@/features/graph/ui/ConfirmModal'
import { deletePaper, listPapers, loadPaper, type PaperMeta, type SavedPaper } from './library'
import { timeAgo } from './timeAgo'

type RecentPapersProps = {
  onOpen: (paper: SavedPaper) => void
}

function RecentPapers({ onOpen }: RecentPapersProps) {
  const [papers, setPapers] = useState<PaperMeta[]>([])
  const [opening, setOpening] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [removing, setRemoving] = useState<PaperMeta | null>(null)

  function refresh() {
    listPapers()
      .then(setPapers)
      // No IndexedDB (some private windows): there's simply nothing to list.
      .catch(() => setPapers([]))
  }

  useEffect(refresh, [])

  async function open(meta: PaperMeta) {
    setOpening(meta.id)
    setError(null)
    try {
      const saved = await loadPaper(meta.id)
      if (saved) {
        onOpen(saved)
        return
      }
      setError(`“${meta.title}” is no longer saved in this browser.`)
      refresh()
    } catch {
      setError(`Couldn't open “${meta.title}”. Try uploading the PDF again.`)
    }
    setOpening(null)
  }

  async function remove(meta: PaperMeta) {
    try {
      await deletePaper(meta.id)
    } catch {
      setError(`Couldn't remove “${meta.title}”.`)
    }
    refresh()
  }

  if (papers.length === 0 && !error) return null

  return (
    <section aria-labelledby="recent-papers" className="flex flex-col gap-2 text-left">
      <h2 id="recent-papers" className="text-sm font-semibold text-base-content/70">
        Recent papers
      </h2>

      {error && (
        <div role="alert" className="alert alert-warning alert-soft py-2 text-sm">
          {error}
        </div>
      )}

      {papers.length > 0 && (
        <ul className="list max-h-72 overflow-y-auto rounded-box border border-base-300 bg-base-100">
          {papers.map((meta) => (
            <li key={meta.id} className="list-row items-center gap-2 py-2 hover:bg-base-200/60">
              <button
                type="button"
                className="list-col-grow min-w-0 cursor-pointer text-left disabled:cursor-wait"
                disabled={opening !== null}
                onClick={() => open(meta)}
              >
                <span className="block truncate font-medium">{meta.title}</span>
                <span className="block truncate text-xs text-base-content/60">
                  {meta.fileName} · {timeAgo(meta.openedAt)}
                </span>
              </button>
              {opening === meta.id ? (
                <span className="loading loading-spinner loading-sm mx-2 text-primary" aria-label="Opening" />
              ) : (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm btn-square"
                  aria-label={`Remove ${meta.title}`}
                  title="Remove from this browser"
                  disabled={opening !== null}
                  onClick={() => setRemoving(meta)}
                >
                  ✕
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {removing && (
        <ConfirmModal
          title="Remove this paper?"
          body={`“${removing.title}” and your graph edits and highlights for it will be deleted from this browser. It can't be undone.`}
          confirmLabel="Remove"
          onConfirm={() => remove(removing)}
          onClose={() => setRemoving(null)}
        />
      )}
    </section>
  )
}

export default RecentPapers
