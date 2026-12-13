// The rules for editing a paper's graph, as pure functions: (state, args) → new state.
// useGraphEditor.ts wires these to React state, localStorage, and undo.
// Keeping them pure means they can be unit-tested (editorState.test.ts).
import type { GraphEdge, GraphNode, PaperGraph, Relation, Section, Source } from '@shared/graph'
import { NODE_HEIGHT, NODE_WIDTH, initialPositions, type NodePosition, type Positions } from '@/features/graph/model/layout'
import { COLOR_NAMES } from '@/features/pdf/highlightColors'

export type EditorState = {
  graph: PaperGraph
  positions: Positions
  sections: Section[]
  // True once the user has changed anything (cleared by "Reset to AI graph").
  edited: boolean
}

// What's saved in localStorage. Version 2: the graph is laid out claim-first.
// Version 1 saves were laid out evidence-first and get mirrored when loaded.
export type StoredEditorState = EditorState & { version: 2 }

export type NodeInput = {
  type: GraphNode['type']
  text: string
  source?: Source
}

export type DeleteRequest = {
  nodeIds?: string[]
  edgeIds?: string[]
  sectionIds?: string[]
}

type Point = { x: number; y: number }
type Box = Point & { width: number; height: number }

const SECTION_WIDTH = 360
const SECTION_HEIGHT = 260
// Space between a section's top edge and the first node inside it (room for the name).
const SECTION_HEADER = 44
const GAP = 16
// Gap between the AI's graph and the column where new nodes stack up.
const NEW_NODE_COLUMN_GAP = 80

// ---- Loading and saving ----

// The section the AI's method nodes start in. A normal section otherwise:
// the user can rename, resize, or delete it.
export const METHODS_SECTION_ID = 'ai-methods'

export function fromAi(graph: PaperGraph): EditorState {
  const positions = initialPositions(graph)
  const methods = methodsSection(graph, positions)
  return { graph, positions: methods?.positions ?? positions, sections: methods ? [methods.section] : [], edited: false }
}

// Wraps the methods column (from initialPositions) in a section, so the study
// design reads as one labeled block. Null when the paper has no methods.
function methodsSection(graph: PaperGraph, positions: Positions): { section: Section; positions: Positions } | null {
  const ids = graph.nodes.filter((n) => n.type === 'method').map((n) => n.id)
  if (!ids.length) return null

  const corners = ids.map((id) => positions[id])
  const x = Math.min(...corners.map((p) => p.x)) - GAP
  const y = Math.min(...corners.map((p) => p.y)) - SECTION_HEADER
  const section: Section = {
    id: METHODS_SECTION_ID,
    name: 'Methods & study design',
    color: 'green',
    x,
    y,
    width: NODE_WIDTH + 2 * GAP,
    height: Math.max(...corners.map((p) => p.y)) + NODE_HEIGHT + GAP - y,
  }

  const inside = { ...positions }
  for (const id of ids) {
    inside[id] = { x: positions[id].x - x, y: positions[id].y - y, sectionId: section.id }
  }
  return { section, positions: inside }
}

// Reads a saved state (the raw localStorage string). Falls back to the AI graph
// when there's nothing saved or the data is unusable.
export function parseSaved(raw: string | null, aiGraph: PaperGraph): EditorState {
  if (raw) {
    try {
      const saved = readStored(JSON.parse(raw))
      if (saved) return saved
    } catch {
      // Bad data: start from the AI graph.
    }
  }
  return fromAi(aiGraph)
}

// Turns stored data (a localStorage save, or a backup file's state) back into an
// editor state, mirroring version 1 saves. Null if it isn't a usable save.
export function readStored(value: unknown): EditorState | null {
  if (typeof value !== 'object' || value === null) return null
  const parsed = value as Partial<EditorState> & { version?: number }
  if (
    (parsed.version !== 1 && parsed.version !== 2) ||
    !parsed.graph ||
    !Array.isArray(parsed.graph.nodes) ||
    !Array.isArray(parsed.graph.edges) ||
    !parsed.positions ||
    !Array.isArray(parsed.sections)
  ) {
    return null
  }
  const saved: EditorState = {
    graph: parsed.graph,
    positions: parsed.positions,
    sections: parsed.sections,
    edited: Boolean(parsed.edited),
  }
  return parsed.version === 1 ? mirror(saved) : saved
}

export function toStored(s: EditorState): StoredEditorState {
  return { version: 2, ...s }
}

// Flips a layout left-to-right, keeping the user's arrangement and sections.
// Used for saves from before the graph was laid out claim-first.
export function mirror(s: EditorState): EditorState {
  const sections = s.sections.map((sec) => ({ ...sec, x: -(sec.x + sec.width) }))
  const positions: Positions = {}
  for (const [id, p] of Object.entries(s.positions)) {
    const section = s.sections.find((sec) => sec.id === p.sectionId)
    positions[id] = {
      ...p,
      x: section ? section.width - (p.x + NODE_WIDTH) : -(p.x + NODE_WIDTH),
    }
  }
  return { ...s, positions, sections }
}

// ---- Nodes ----

// Adds a node. `at` is a spot on the canvas (top-left corner), e.g. where the
// user double-clicked or dropped a link. Without it, the node goes to a free
// slot in its section, or stacks in a column right of the AI's graph.
export function addNode(s: EditorState, node: GraphNode, sectionId: string | null = null, at?: Point): EditorState {
  const section = s.sections.find((sec) => sec.id === sectionId)
  let position: NodePosition
  if (at) {
    position = section
      ? { x: Math.max(GAP, at.x - section.x), y: Math.max(SECTION_HEADER, at.y - section.y), sectionId: section.id }
      : { x: at.x, y: at.y, sectionId: null }
  } else if (section) {
    position = slotInSection(s, section)
  } else {
    const loose = Object.entries(s.positions).filter(([, p]) => !p.sectionId)
    const aiLoose = loose.filter(([id]) => s.graph.nodes.find((n) => n.id === id)?.origin !== 'user')
    // Also clear the AI's methods section, which sits right of the argument.
    const aiSections = s.sections.filter((sec) => sec.id === METHODS_SECTION_ID)
    const right =
      Math.max(0, ...aiLoose.map(([, p]) => p.x + NODE_WIDTH), ...aiSections.map((sec) => sec.x + sec.width)) +
      NEW_NODE_COLUMN_GAP
    const top = Math.min(...loose.map(([, p]) => p.y), 0)
    const inColumn = loose.filter(([, p]) => p.x === right).length
    position = { x: right, y: top + inColumn * (NODE_HEIGHT + GAP), sectionId: null }
  }

  return {
    ...s,
    graph: { ...s.graph, nodes: [...s.graph.nodes, node] },
    positions: { ...s.positions, [node.id]: position },
    sections: section ? growToFit(s.sections, section.id, position) : s.sections,
  }
}

// Changes a node's type or text. AI-made nodes get marked as edited. New text
// drops the AI's rating of how fully the quote backs it, which was about the old text.
export function updateNode(s: EditorState, id: string, patch: Partial<Pick<GraphNode, 'type' | 'text'>>): EditorState {
  return {
    ...s,
    graph: {
      ...s.graph,
      nodes: s.graph.nodes.map((n) => {
        if (n.id !== id) return n
        const edited = n.origin !== 'user' ? true : n.edited
        const textChanged = patch.text !== undefined && patch.text !== n.text
        return { ...n, ...patch, edited, ...(textChanged && n.source && { source: withoutRating(n.source) }) }
      }),
    },
  }
}

function withoutRating(source: Source): Source {
  const rest = { ...source }
  delete rest.support
  delete rest.gap
  return rest
}

// Saves where a node was dragged to (and which section it landed in).
export function moveNode(s: EditorState, id: string, position: NodePosition): EditorState {
  return {
    ...s,
    positions: { ...s.positions, [id]: position },
    sections: position.sectionId ? growToFit(s.sections, position.sectionId, position) : s.sections,
  }
}

// Puts a node in a section (or takes it out) from a menu rather than by dragging.
export function setNodeSection(s: EditorState, id: string, sectionId: string | null): EditorState {
  const current = s.positions[id]
  if (!current || current.sectionId === sectionId) return s

  const section = s.sections.find((sec) => sec.id === sectionId)
  const position: NodePosition = section
    ? slotInSection(s, section)
    : { ...absolutePosition(current, s.sections), sectionId: null }
  return {
    ...s,
    positions: { ...s.positions, [id]: position },
    sections: section ? growToFit(s.sections, section.id, position) : s.sections,
  }
}

// ---- Links (stored supporter → supported) ----

export function addEdge(s: EditorState, edge: GraphEdge): EditorState {
  return { ...s, graph: { ...s.graph, edges: [...s.graph.edges, edge] } }
}

export function updateEdge(s: EditorState, id: string, relation: Relation): EditorState {
  return {
    ...s,
    graph: { ...s.graph, edges: s.graph.edges.map((e) => (e.id === id ? { ...e, relation } : e)) },
  }
}

// ---- Sections ----

// A new, empty section centered on a point, with the next name and color.
export function makeSection(s: EditorState, id: string, center: Point): Section {
  return {
    id,
    name: `Section ${s.sections.length + 1}`,
    color: COLOR_NAMES[s.sections.length % COLOR_NAMES.length],
    x: center.x - SECTION_WIDTH / 2,
    y: center.y - SECTION_HEIGHT / 2,
    width: SECTION_WIDTH,
    height: SECTION_HEIGHT,
  }
}

export function addSection(s: EditorState, section: Section): EditorState {
  return { ...s, sections: [...s.sections, section] }
}

export function updateSection(s: EditorState, id: string, patch: Partial<Omit<Section, 'id'>>): EditorState {
  return { ...s, sections: s.sections.map((sec) => (sec.id === id ? { ...sec, ...patch } : sec)) }
}

// Resizing from the left or top edge moves the section's corner, so the
// nodes inside are shifted back to stay where they were on screen.
export function resizeSection(s: EditorState, id: string, box: Box): EditorState {
  const old = s.sections.find((sec) => sec.id === id)
  if (!old) return s
  const dx = box.x - old.x
  const dy = box.y - old.y
  const positions = { ...s.positions }
  if (dx || dy) {
    for (const [nodeId, p] of Object.entries(positions)) {
      if (p.sectionId === id) positions[nodeId] = { ...p, x: p.x - dx, y: p.y - dy }
    }
  }
  return { ...s, positions, sections: s.sections.map((sec) => (sec.id === id ? { ...sec, ...box } : sec)) }
}

// ---- Deleting ----

// Deletes nodes (with their links), links, and sections. Nodes in a deleted
// section stay on the canvas, just outside any section.
export function deleteItems(s: EditorState, { nodeIds = [], edgeIds = [], sectionIds = [] }: DeleteRequest): EditorState {
  const nodes = new Set(nodeIds)
  const edges = new Set(edgeIds)
  const sections = new Set(sectionIds)

  const positions: Positions = {}
  for (const [id, p] of Object.entries(s.positions)) {
    if (nodes.has(id)) continue
    positions[id] = p.sectionId && sections.has(p.sectionId) ? { ...absolutePosition(p, s.sections), sectionId: null } : p
  }
  return {
    ...s,
    graph: {
      ...s.graph,
      nodes: s.graph.nodes.filter((n) => !nodes.has(n.id)),
      edges: s.graph.edges.filter((e) => !edges.has(e.id) && !nodes.has(e.from) && !nodes.has(e.to)),
    },
    positions,
    sections: s.sections.filter((sec) => !sections.has(sec.id)),
  }
}

// "Deleted 1 node, 2 links" for the undo toast, or null if nothing was picked.
export function deleteMessage({ nodeIds = [], edgeIds = [], sectionIds = [] }: DeleteRequest): string | null {
  const parts = [
    nodeIds.length && plural(nodeIds.length, 'node'),
    edgeIds.length && plural(edgeIds.length, 'link'),
    sectionIds.length && plural(sectionIds.length, 'section'),
  ].filter(Boolean)
  return parts.length ? `Deleted ${parts.join(', ')}` : null
}

// ---- Whole graph ----

// Re-runs the automatic layout for nodes that aren't in a section.
export function relayout(s: EditorState): EditorState {
  const fresh = initialPositions(s.graph)
  const positions = { ...s.positions }
  for (const [id, p] of Object.entries(fresh)) {
    if (!positions[id]?.sectionId) positions[id] = p
  }
  return { ...s, positions }
}

// ---- Helpers ----

// Top-left corner of a node on the canvas, whether or not it's in a section.
export function absolutePosition(pos: NodePosition, sections: Section[]): Point {
  const section = sections.find((sec) => sec.id === pos.sectionId)
  return section ? { x: pos.x + section.x, y: pos.y + section.y } : { x: pos.x, y: pos.y }
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`
}

// A free spot inside a section: below the nodes already in it.
function slotInSection(s: EditorState, section: Section): NodePosition {
  const inside = Object.values(s.positions).filter((p) => p.sectionId === section.id)
  const bottom = Math.max(SECTION_HEADER - GAP, ...inside.map((p) => p.y + NODE_HEIGHT))
  return { x: GAP, y: bottom + GAP, sectionId: section.id }
}

// Makes a section big enough to hold a node at the given (relative) position.
function growToFit(sections: Section[], id: string, pos: NodePosition): Section[] {
  return sections.map((sec) =>
    sec.id === id
      ? {
          ...sec,
          width: Math.max(sec.width, pos.x + NODE_WIDTH + GAP),
          height: Math.max(sec.height, pos.y + NODE_HEIGHT + GAP),
        }
      : sec,
  )
}
