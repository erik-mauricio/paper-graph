import { describe, expect, it } from 'vitest'
import type { PaperGraph } from '@shared/graph'
import { sampleGraph } from '@/data/sampleGraph'
import { filterNodes, isFiltering, type FilterChip } from './filter'

const ids = (graph: PaperGraph, query: string, chips: FilterChip[] = []) =>
  filterNodes(graph, { query, chips: new Set(chips) }).map((n) => n.id)

describe('filterNodes', () => {
  it('matches node text and quotes, ignoring case, dashes, and spacing', () => {
    // "slow-wave" in the text of c2 and e3, written differently here.
    expect(ids(sampleGraph, 'SLOW WAVE')).toEqual(expect.arrayContaining(['c2', 'e3']))
    // Only in e1's quote, not its text.
    expect(ids(sampleGraph, 'p < 0.01')).toEqual(['e1'])
  })

  it('keeps only the types that are switched on', () => {
    const claims = ids(sampleGraph, '', ['claim'])
    expect(claims.length).toBeGreaterThan(0)
    expect(claims.every((id) => sampleGraph.nodes.find((n) => n.id === id)?.type === 'claim')).toBe(true)
    expect(ids(sampleGraph, '', ['claim', 'method'])).toHaveLength(claims.length + 3)
  })

  it('combines the search with the chips', () => {
    expect(ids(sampleGraph, 'caffeine', ['claim'])).toEqual(['c4'])
  })

  it('shows only weak spots when that chip is on', () => {
    const graph: PaperGraph = {
      ...sampleGraph,
      nodes: [...sampleGraph.nodes, { id: 'lonely', type: 'claim', text: 'Nothing backs this.' }],
    }
    // c3's quote only partly backs it (sampleGraph).
    expect(ids(graph, '', ['weak'])).toEqual(['c3', 'lonely'])
    expect(ids(graph, '', ['weak', 'evidence'])).toEqual([])
  })
})

describe('isFiltering', () => {
  it('is off for an empty or blank search with no chips', () => {
    expect(isFiltering({ query: '  ', chips: new Set() })).toBe(false)
    expect(isFiltering({ query: 'x', chips: new Set() })).toBe(true)
    expect(isFiltering({ query: '', chips: new Set<FilterChip>(['note']) })).toBe(true)
  })
})
