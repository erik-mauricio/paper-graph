// The user's edits to one paper's graph (nodes, links, sections, and where
// everything sits), saved in this browser. Starts from the AI graph.
// The editing rules live in editorState.ts and undo/redo in history.ts; this
// hook adds React state, localStorage, ids, and the toast shown after a
// delete. Created in pages/ResultsPage.tsx.
import { useEffect, useRef, useState } from 'react'
import type { GraphEdge, GraphNode, PaperGraph, Relation, Section } from '@shared/graph'
import type { NodePosition } from '@/features/graph/model/layout'
import * as edit from './editorState'
import type { DeleteRequest, EditorState, NodeInput } from './editorState'
import * as history from './history'

export type { NodeInput } from './editorState'

// The "Deleted … · Undo" toast. Any other change hides it, since its Undo
// would then undo that change instead.
type DeleteToast = { message: string; at: number }

const newId = (prefix: string) => `${prefix}-${crypto.randomUUID().slice(0, 8)}`

function load(key: string, aiGraph: PaperGraph): EditorState {
  try {
    return edit.parseSaved(localStorage.getItem(key), aiGraph)
  } catch {
    // Storage blocked: start from the AI graph.
    return edit.fromAi(aiGraph)
  }
}

export function useGraphEditor(key: string, aiGraph: PaperGraph) {
  const [steps, setSteps] = useState(() => history.startHistory(load(key, aiGraph)))
  const state = steps.present
  const [deleteToast, setDeleteToast] = useState<DeleteToast | null>(null)
  // Inside group(): the first change makes an undo step, the rest join it.
  const grouping = useRef<'off' | 'waiting' | 'started'>('off')

  useEffect(() => {
    try {
      if (state.edited) localStorage.setItem(key, JSON.stringify(edit.toStored(state)))
      else localStorage.removeItem(key)
    } catch {
      // Storage blocked or full: edits still work for this visit.
    }
  }, [key, state])

  // Applies a change as one undo step and marks the graph as edited.
  function change(update: (s: EditorState) => EditorState) {
    const joinStep = grouping.current === 'started'
    if (grouping.current === 'waiting') grouping.current = 'started'
    setSteps((h) => {
      const next = { ...update(h.present), edited: true }
      return joinStep ? history.amend(h, next) : history.record(h, next)
    })
    setDeleteToast(null)
  }

  // Runs several changes as a single undo step (e.g. add a node and link it).
  function group(run: () => void) {
    if (grouping.current !== 'off') return run()
    grouping.current = 'waiting'
    try {
      run()
    } finally {
      grouping.current = 'off'
    }
  }

  // Adds a node; see editorState.addNode for where it's placed.
  function addNode(input: NodeInput, sectionId: string | null = null, at?: { x: number; y: number }): GraphNode {
    const node: GraphNode = { id: newId('u'), origin: 'user', ...input }
    change((s) => edit.addNode(s, node, sectionId, at))
    return node
  }

  function addEdge(from: string, to: string, relation: Relation) {
    const edge: GraphEdge = { id: newId('ul'), from, to, relation }
    change((s) => edit.addEdge(s, edge))
  }

  function addSection(center: { x: number; y: number }): Section {
    const section = edit.makeSection(state, newId('s'), center)
    change((s) => edit.addSection(s, section))
    return section
  }

  // Deletes in one undoable step and shows the undo toast.
  function deleteItems(request: DeleteRequest) {
    const message = edit.deleteMessage(request)
    if (!message) return
    change((s) => edit.deleteItems(s, request))
    setDeleteToast({ message, at: Date.now() })
  }

  function undo() {
    setSteps(history.undo)
    setDeleteToast(null)
  }

  function redo() {
    setSteps(history.redo)
    setDeleteToast(null)
  }

  // Goes back to what the AI made, unedited. Undoable, like any other change.
  function resetToAi() {
    setSteps((h) => history.record(h, edit.fromAi(aiGraph)))
    setDeleteToast(null)
  }

  return {
    graph: state.graph,
    positions: state.positions,
    sections: state.sections,
    edited: state.edited,
    canUndo: steps.past.length > 0,
    canRedo: steps.future.length > 0,
    deleteToast,
    group,
    addNode,
    updateNode: (id: string, patch: Partial<Pick<GraphNode, 'type' | 'text'>>) =>
      change((s) => edit.updateNode(s, id, patch)),
    moveNode: (id: string, position: NodePosition) => change((s) => edit.moveNode(s, id, position)),
    setNodeSection: (id: string, sectionId: string | null) => change((s) => edit.setNodeSection(s, id, sectionId)),
    addEdge,
    updateEdge: (id: string, relation: Relation) => change((s) => edit.updateEdge(s, id, relation)),
    addSection,
    updateSection: (id: string, patch: Partial<Omit<Section, 'id'>>) =>
      change((s) => edit.updateSection(s, id, patch)),
    resizeSection: (id: string, box: { x: number; y: number; width: number; height: number }) =>
      change((s) => edit.resizeSection(s, id, box)),
    deleteItems,
    undo,
    redo,
    dismissDeleteToast: () => setDeleteToast(null),
    relayout: () => change(edit.relayout),
    // Replaces the whole graph with a restored backup (export/backup.ts). Undoable.
    restore: (next: EditorState) => change(() => next),
    resetToAi,
  }
}

export type GraphEditor = ReturnType<typeof useGraphEditor>
