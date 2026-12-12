import { describe, expect, it } from 'vitest'
import { BadOutputError, validateGraph } from './validateGraph.ts'

const source = { page: 1, quote: 'a quote' }
const claim = (id: string, extra: object = {}) => ({ id, type: 'claim', text: `claim ${id}`, source, ...extra })
const edge = (id: string, from: string, to: string, relation = 'supports') => ({ id, from, to, relation })

const fact = { text: 'a point', source }
const context = {
  summary: 'What the paper does.',
  topic: 'sleep memory',
  background: [fact],
  study: { kind: 'experiment', question: fact, design: [fact], participants: [], groups: [], measures: [fact] },
}

describe('validateGraph', () => {
  it('passes a good graph through unchanged', () => {
    const raw = {
      title: 'A paper',
      context,
      nodes: [claim('c1'), { id: 'e1', type: 'evidence', text: 'a result', source }],
      edges: [edge('l1', 'e1', 'c1')],
    }
    expect(validateGraph(raw)).toEqual(raw)
  })

  it("keeps a node's support rating, and a gap only on a partial one", () => {
    const rated = (id: string, rating: object) => claim(id, { source: { ...source, ...rating } })
    const graph = validateGraph({
      title: 't',
      nodes: [
        rated('c1', { support: 'partial', gap: ' Only one group. ' }),
        rated('c2', { support: 'full', gap: '' }),
        rated('c3', { support: 'full', gap: 'stray gap' }),
        rated('c4', { support: 'partial', gap: '  ' }),
        rated('c5', { support: 'mostly', gap: 'x' }),
      ],
      edges: [],
    })
    expect(graph.nodes.map((n) => n.source)).toEqual([
      { ...source, support: 'partial', gap: 'Only one group.' },
      { ...source, support: 'full' },
      { ...source, support: 'full' },
      { ...source, support: 'partial' },
      source,
    ])
  })

  it('drops nodes with no text, an unknown type, or a repeated id', () => {
    const raw = {
      title: 't',
      nodes: [
        claim('c1'),
        claim('c2', { text: '   ' }),
        claim('c3', { type: 'note' }),
        claim('c1', { text: 'a second c1' }),
        null,
      ],
      edges: [],
    }
    expect(validateGraph(raw).nodes.map((n) => n.text)).toEqual(['claim c1'])
  })

  it('keeps a node whose source is broken, without the source', () => {
    const graph = validateGraph({ title: 't', nodes: [claim('c1', { source: { page: 0, quote: 'q' } })], edges: [] })
    expect(graph.nodes[0]).toEqual({ id: 'c1', type: 'claim', text: 'claim c1' })
  })

  it('drops links that are malformed, point nowhere, or loop back', () => {
    const raw = {
      title: 't',
      nodes: [claim('c1'), claim('c2')],
      edges: [
        edge('l1', 'c2', 'c1'),
        edge('l2', 'c2', 'missing'),
        edge('l3', 'c1', 'c1'),
        edge('l4', 'c2', 'c1', 'refutes'),
        { id: 'l5', from: 'c2' },
      ],
    }
    expect(validateGraph(raw).edges.map((e) => e.id)).toEqual(['l1'])
  })

  it('treats a missing edge list as no links', () => {
    expect(validateGraph({ title: 't', nodes: [claim('c1')] }).edges).toEqual([])
  })

  it('gives a graph with no title a placeholder one', () => {
    expect(validateGraph({ nodes: [claim('c1')], edges: [] }).title).toBe('Untitled paper')
  })

  it('drops a broken overview but keeps the graph', () => {
    const graph = validateGraph({ title: 't', context: { summary: 's' }, nodes: [claim('c1')], edges: [] })
    expect(graph.context).toBeUndefined()
    expect(graph.nodes).toHaveLength(1)
  })

  it('keeps only the good facts and groups in the overview', () => {
    const raw = {
      title: 't',
      nodes: [claim('c1')],
      edges: [],
      context: {
        ...context,
        background: [fact, { text: 'no source' }],
        study: {
          ...context.study,
          kind: 'survey',
          groups: [
            { name: 'placebo', role: 'control', description: 'got a sugar pill', source },
            { name: 'odd', role: 'boss', description: 'd', source },
          ],
        },
      },
    }
    const study = validateGraph(raw).context?.study
    expect(validateGraph(raw).context?.background).toEqual([fact])
    expect(study?.kind).toBe('other')
    expect(study?.groups.map((g) => g.name)).toEqual(['placebo'])
  })

  it('keeps "states no limitations" apart from "limitations not extracted"', () => {
    const withLimits = (limitations?: unknown) =>
      validateGraph({ title: 't', nodes: [claim('c1')], edges: [], context: { ...context, limitations } }).context
    expect(withLimits([fact, { text: 'no source' }])?.limitations).toEqual([fact])
    expect(withLimits([])?.limitations).toEqual([])
    expect(withLimits(undefined)).not.toHaveProperty('limitations')
  })

  it('rejects an answer that is not a graph', () => {
    expect(() => validateGraph(null)).toThrow(BadOutputError)
    expect(() => validateGraph([])).toThrow(BadOutputError)
    expect(() => validateGraph({ title: 't', nodes: 'c1' })).toThrow(BadOutputError)
  })

  it('rejects a graph with no usable claims', () => {
    const raw = { title: 't', nodes: [{ id: 'e1', type: 'evidence', text: 'a result', source }], edges: [] }
    expect(() => validateGraph(raw)).toThrow(BadOutputError)
  })

  it('gives the user a readable message and the log a reason', () => {
    try {
      validateGraph({ title: 't', nodes: [], edges: [] })
      expect.unreachable()
    } catch (error) {
      expect(error).toBeInstanceOf(BadOutputError)
      expect((error as BadOutputError).message).toMatch(/couldn't be read/)
      expect((error as BadOutputError).reason).toBe('no usable claims')
    }
  })
})
