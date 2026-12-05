// A backup of the user's work on one paper's graph (nodes, links, sections,
// positions) as a JSON file, and reading one back. The file names the paper it
// came from, so restoring onto a different PDF can be flagged first.
import { readStored, toStored, type EditorState, type StoredEditorState } from '@/features/graph/editor/editorState'

export type GraphBackup = {
  app: 'papergraph'
  kind: 'graph-backup'
  // The paper's id (library/paperId.ts) and title when the backup was made.
  paperId: string
  title: string
  exportedAt: string
  state: StoredEditorState
}

export type ReadBackupResult =
  | { ok: true; state: EditorState; paperId: string; title: string }
  | { ok: false; error: string }

export function makeBackup(state: EditorState, paperId: string, date = new Date()): GraphBackup {
  return {
    app: 'papergraph',
    kind: 'graph-backup',
    paperId,
    title: state.graph.title,
    exportedAt: date.toISOString(),
    state: toStored(state),
  }
}

// Reads a backup file's text. The error says what's wrong, for the user.
export function readBackup(text: string): ReadBackupResult {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { ok: false, error: "That file isn't a PaperGraph backup (it isn't JSON)." }
  }

  const backup = data as Partial<GraphBackup> | null
  if (backup?.app !== 'papergraph' || backup.kind !== 'graph-backup') {
    return { ok: false, error: "That file isn't a PaperGraph backup." }
  }

  const state = readStored(backup.state)
  if (!state) return { ok: false, error: 'That backup is damaged or from a newer version of PaperGraph.' }

  return {
    ok: true,
    state,
    paperId: typeof backup.paperId === 'string' ? backup.paperId : '',
    title: typeof backup.title === 'string' ? backup.title : state.graph.title,
  }
}
