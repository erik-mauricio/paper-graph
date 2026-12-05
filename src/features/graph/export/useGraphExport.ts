// The ⋯ menu's export and restore actions for the graph: Markdown outline,
// PNG image, JSON backup, and restoring a backup (after a confirm). Keeps the
// notice shown afterwards and the restore waiting to be confirmed.
// Used by canvas/GraphView.tsx.
import { useState, type RefObject } from 'react'
import { useReactFlow } from '@xyflow/react'
import type { PaperContext } from '@shared/graph'
import type { EditorState } from '@/features/graph/editor/editorState'
import type { GraphEditor } from '@/features/graph/editor/useGraphEditor'
import type { Notice } from '@/features/graph/ui/NoticeToast'
import { makeBackup, readBackup } from './backup'
import { download, fileBaseName } from './download'
import { graphImage } from './graphImage'
import { toMarkdown } from './toMarkdown'

// What the exports need to know about the paper beyond the graph itself.
export type ExportPaper = {
  // The paper's id (library/paperId.ts), stored in backups.
  id: string
  fileName: string
  // The AI's overview, for the Markdown summary.
  context?: PaperContext
}

export type ExportKind = 'markdown' | 'image' | 'backup'

// A backup read and checked, waiting for the user to confirm.
export type PendingRestore = {
  state: EditorState
  // The backup's paper title, when it was made from a different PDF.
  otherPaper: string | null
}

type Options = {
  editor: GraphEditor
  paper: ExportPaper
  wrapperRef: RefObject<HTMLDivElement | null>
  // Gets the canvas ready for a picture (e.g. clears the selection dimming).
  prepareCapture: () => Promise<void>
}

export function useGraphExport({ editor, paper, wrapperRef, prepareCapture }: Options) {
  const { getNodes, getNodesBounds } = useReactFlow()
  const [notice, setNotice] = useState<Notice | null>(null)
  const [pendingRestore, setPendingRestore] = useState<PendingRestore | null>(null)
  const name = fileBaseName(editor.graph.title)

  async function exportImage() {
    const wrapper = wrapperRef.current
    const nodes = getNodes()
    if (!wrapper || !nodes.length) return
    setNotice({ tone: 'info', message: 'Making the image…', busy: true })
    try {
      await prepareCapture()
      download(await graphImage(wrapper, getNodesBounds(nodes)), `${name}.png`)
      setNotice(null)
    } catch (error) {
      console.error(error)
      setNotice({ tone: 'error', message: "Couldn't make the image. Try the Markdown export instead." })
    }
  }

  function exportAs(kind: ExportKind) {
    if (kind === 'image') {
      void exportImage()
    } else if (kind === 'markdown') {
      const markdown = toMarkdown(editor.graph, { fileName: paper.fileName, context: paper.context })
      download(new Blob([markdown], { type: 'text/markdown' }), `${name}.md`)
    } else {
      const { graph, positions, sections, edited } = editor
      const backup = makeBackup({ graph, positions, sections, edited }, paper.id)
      download(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }), `${name}-backup.json`)
    }
  }

  // Reads a chosen backup file. A good one waits for confirmRestore.
  async function chooseBackup(file: File) {
    const result = readBackup(await file.text())
    if (!result.ok) {
      setNotice({ tone: 'error', message: result.error })
      return
    }
    const otherPaper = result.paperId && result.paperId !== paper.id ? result.title : null
    setPendingRestore({ state: result.state, otherPaper })
  }

  function confirmRestore() {
    if (!pendingRestore) return
    editor.restore(pendingRestore.state)
    setPendingRestore(null)
    setNotice({ tone: 'success', message: 'Backup restored.' })
  }

  return {
    exportAs,
    chooseBackup,
    pendingRestore,
    confirmRestore,
    cancelRestore: () => setPendingRestore(null),
    notice,
    dismissNotice: () => setNotice(null),
  }
}
