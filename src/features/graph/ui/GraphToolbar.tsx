// Buttons over the graph: + Node, + Section, and the ⋯ menu (Tidy layout,
// export, backup and restore, Reset).
import { useRef, useState, type MouseEvent } from 'react'
import type { ExportKind } from '@/features/graph/export/useGraphExport'
import ConfirmModal from './ConfirmModal'

type GraphToolbarProps = {
  edited: boolean
  onAddNode: () => void
  onAddSection: () => void
  onRelayout: () => void
  onExport: (kind: ExportKind) => void
  // A backup file the user picked to restore.
  onRestoreFile: (file: File) => void
  onReset: () => void
}

const EXPORTS: { kind: ExportKind; label: string; hint: string }[] = [
  { kind: 'markdown', label: 'Markdown outline', hint: 'Claims, evidence, quotes, and notes' },
  { kind: 'image', label: 'Image (PNG)', hint: 'The whole graph as a picture' },
  { kind: 'backup', label: 'Backup file (JSON)', hint: 'Your edits, to restore later' },
]

// A menu item with its hint on a second line, so short hints don't wrap into a column.
const STACKED = 'flex flex-col items-start gap-0'

// Buttons over the top-left of the graph for adding things and tidying up.
function GraphToolbar({ edited, onAddNode, onAddSection, onRelayout, onExport, onRestoreFile, onReset }: GraphToolbarProps) {
  const [confirmReset, setConfirmReset] = useState(false)
  const backupInput = useRef<HTMLInputElement>(null)

  // Close the <details> dropdown after picking an item.
  function closeMenu(e: MouseEvent<HTMLElement>) {
    e.currentTarget.closest('details')?.removeAttribute('open')
  }

  return (
    <div className="flex items-center gap-1">
      <div className="join shadow-sm">
        <div className="tooltip tooltip-bottom" data-tip="Add your own claim, evidence, or note">
          <button type="button" className="btn btn-sm join-item" onClick={onAddNode}>
            + Node
          </button>
        </div>
        <div className="tooltip tooltip-bottom" data-tip="Draw a box to group nodes">
          <button type="button" className="btn btn-sm join-item" onClick={onAddSection}>
            + Section
          </button>
        </div>
      </div>
      <details className="dropdown">
        <summary className="btn btn-sm btn-square shadow-sm" aria-label="More graph options">
          ⋯
        </summary>
        <ul className="dropdown-content menu z-20 mt-1 w-64 rounded-box border border-base-300 bg-base-100 p-2 shadow-lg">
          <li>
            <button
              type="button"
              className={STACKED}
              onClick={(e) => {
                closeMenu(e)
                onRelayout()
              }}
            >
              Tidy layout
              <span className="text-xs text-base-content/60">Nodes in sections stay put</span>
            </button>
          </li>
          <li className="menu-title pb-1">Export</li>
          {EXPORTS.map(({ kind, label, hint }) => (
            <li key={kind}>
              <button
                type="button"
                className={STACKED}
                onClick={(e) => {
                  closeMenu(e)
                  onExport(kind)
                }}
              >
                {label}
                <span className="text-xs text-base-content/60">{hint}</span>
              </button>
            </li>
          ))}
          <li className="menu-title pb-1">Your edits</li>
          <li>
            <button
              type="button"
              onClick={(e) => {
                closeMenu(e)
                backupInput.current?.click()
              }}
            >
              Restore from backup…
            </button>
          </li>
          <li className={edited ? '' : 'menu-disabled'}>
            <button
              type="button"
              className="text-error"
              disabled={!edited}
              onClick={(e) => {
                closeMenu(e)
                setConfirmReset(true)
              }}
            >
              Reset to AI graph
            </button>
          </li>
        </ul>
      </details>

      <input
        ref={backupInput}
        type="file"
        accept="application/json,.json"
        className="hidden"
        aria-label="Backup file to restore"
        onChange={(e) => {
          const file = e.target.files?.[0]
          // Let the same file be picked again.
          e.target.value = ''
          if (file) onRestoreFile(file)
        }}
      />

      {confirmReset && (
        <ConfirmModal
          title="Reset to the AI's graph?"
          body="This removes every node, link, section, and edit you made to this paper's graph. It can't be undone."
          confirmLabel="Reset graph"
          onConfirm={onReset}
          onClose={() => setConfirmReset(false)}
        />
      )}
    </div>
  )
}

export default GraphToolbar
