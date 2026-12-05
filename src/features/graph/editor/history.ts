// Undo and redo for the graph editor, as pure functions: the states before the
// current one (past), the current one (present), and the ones undone (future).
// useGraphEditor.ts keeps one of these in React state. Unit-tested in history.test.ts.
import type { EditorState } from './editorState'

export type History = {
  past: EditorState[]
  present: EditorState
  future: EditorState[]
}

// How many steps back can be undone.
export const HISTORY_LIMIT = 50

export function startHistory(present: EditorState): History {
  return { past: [], present, future: [] }
}

// True when two states show the same graph (the `edited` flag aside).
export function sameContent(a: EditorState, b: EditorState): boolean {
  if (a.graph === b.graph && a.positions === b.positions && a.sections === b.sections) return true
  return (
    JSON.stringify([a.graph, a.positions, a.sections]) === JSON.stringify([b.graph, b.positions, b.sections])
  )
}

// Makes `next` the current state, one undo step after the old one. A change
// that changes nothing (a drag that ends where it started) isn't recorded.
// Making a new change throws away anything that was undone.
export function record(h: History, next: EditorState): History {
  if (sameContent(h.present, next)) return h
  return { past: [...h.past, h.present].slice(-HISTORY_LIMIT), present: next, future: [] }
}

// Replaces the current state without a new undo step, so several changes
// (add a node, then link it) undo together.
export function amend(h: History, next: EditorState): History {
  return { ...h, present: next }
}

export function undo(h: History): History {
  const previous = h.past.at(-1)
  if (!previous) return h
  return { past: h.past.slice(0, -1), present: previous, future: [h.present, ...h.future] }
}

export function redo(h: History): History {
  const next = h.future[0]
  if (!next) return h
  return { past: [...h.past, h.present], present: next, future: h.future.slice(1) }
}
