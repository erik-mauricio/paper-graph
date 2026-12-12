// Which nodes the graph's search box and "show only" chips leave in view.
// Text is compared like quotes are (pdf/foldText.ts): case, dashes, line
// breaks, and curly quotes don't matter. Used by canvas/useGraphFilter.ts.
import type { GraphNode, NodeType, PaperGraph } from '@shared/graph'
import { foldAll } from '@/features/pdf/foldText'
import { getWeakSpots } from './graphQueries'

// A "show only" chip: a node type, or the graph's weak spots.
export type FilterChip = NodeType | 'weak'

export type GraphFilter = {
  query: string
  chips: ReadonlySet<FilterChip>
}

export function isFiltering(filter: GraphFilter): boolean {
  return foldAll(filter.query) !== '' || filter.chips.size > 0
}

// The ids of every weak spot (graphQueries getWeakSpots).
export function weakSpotIds(graph: PaperGraph): Set<string> {
  const spots = getWeakSpots(graph)
  return new Set([...spots.noEvidence, ...spots.onlyChallenged, ...spots.unverified, ...spots.partial].map((n) => n.id))
}

// The nodes that pass, in graph order. With several type chips on, a node
// needs any one of them; the weak-spots chip and the search also have to match.
export function filterNodes(graph: PaperGraph, filter: GraphFilter): GraphNode[] {
  const query = foldAll(filter.query)
  const types = [...filter.chips].filter((c): c is NodeType => c !== 'weak')
  const weak = filter.chips.has('weak') ? weakSpotIds(graph) : null

  return graph.nodes.filter((node) => {
    if (types.length && !types.includes(node.type)) return false
    if (weak && !weak.has(node.id)) return false
    if (query && !foldAll(`${node.text} ${node.source?.quote ?? ''}`).includes(query)) return false
    return true
  })
}

// How many nodes each chip covers, for the counts shown on the chips.
export function chipCounts(graph: PaperGraph): Record<FilterChip, number> {
  const count = (type: NodeType) => graph.nodes.filter((n) => n.type === type).length
  return {
    claim: count('claim'),
    evidence: count('evidence'),
    method: count('method'),
    note: count('note'),
    weak: weakSpotIds(graph).size,
  }
}
