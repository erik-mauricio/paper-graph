import { describe, expect, it } from 'vitest'
import type { PaperGraph } from '@shared/graph'
import { toMarkdown } from './toMarkdown'

const date = new Date('2026-12-05T12:00:00Z')

const graph: PaperGraph = {
  title: 'Sleep and\nmemory',
  nodes: [
    { id: 'c1', type: 'claim', text: 'Sleep helps memory.', source: { page: 1, quote: 'Sleep\nhelps.', verified: true } },
    { id: 'c2', type: 'claim', text: 'Naps help too.', source: { page: 2, quote: 'Naps help.', support: 'partial', gap: 'Only\nshort naps.' } },
    { id: 'c3', type: 'claim', text: 'A claim with nothing behind it.' },
    { id: 'e1', type: 'evidence', text: 'Recall rose 20%.', source: { page: 3, quote: 'rose by 20%', verified: false } },
    { id: 'e2', type: 'evidence', text: 'One study found no effect.', source: { page: 4, quote: 'no effect' } },
    { id: 'e3', type: 'evidence', text: 'Stray result.', source: { page: 5, quote: 'stray' } },
    { id: 'm1', type: 'method', text: 'Two groups, one slept.', source: { page: 2, quote: 'two groups' } },
    { id: 'u1', type: 'note', text: 'Check the sample size.', origin: 'user' },
  ],
  edges: [
    { id: 'l1', from: 'e1', to: 'c1', relation: 'supports' },
    { id: 'l2', from: 'e2', to: 'c1', relation: 'contradicts' },
    { id: 'l3', from: 'c2', to: 'c1', relation: 'supports' },
    { id: 'l4', from: 'm1', to: 'e1', relation: 'supports' },
    { id: 'l5', from: 'u1', to: 'c1', relation: 'supports' },
  ],
}

describe('toMarkdown', () => {
  const md = toMarkdown(graph, { fileName: 'sleep.pdf', date })

  it('starts with the title, file, and date on one line each', () => {
    expect(md.startsWith('# Sleep and memory\n\n_sleep.pdf · Exported from PaperGraph on 2026-12-05_\n')).toBe(true)
  })

  it('lists claims in outline order with their numbers', () => {
    const headings = md.split('\n').filter((l) => l.startsWith('### '))
    expect(headings).toEqual([
      '### Claim 1: Sleep helps memory.',
      '### Claim 1a: Naps help too.',
      '### Claim 2: A claim with nothing behind it.',
    ])
  })

  it('puts evidence under its claim with the relation, quote, and page', () => {
    expect(md).toContain('- **Backed by** evidence: Recall rose 20%.\n  > “rose by 20%” (p. 3 · not found word-for-word in the PDF)')
    expect(md).toContain('- **Challenged by** evidence: One study found no effect.\n  > “no effect” (p. 4)')
    expect(md).toContain('- **Backed by** claim 1a: Naps help too.')
    expect(md).toContain('  - Backed by method: Two groups, one slept.')
  })

  it('flags a quote that only partly backs its node, with the gap', () => {
    expect(md).toContain('> “Naps help.” (p. 2)\n>\n> ⚠ Partly supported: Only short naps.')
  })

  it("marks the user's own nodes and says when a claim has nothing behind it", () => {
    expect(md).toContain('- **Backed by** note: Check the sample size. _(yours)_')
    expect(md).toContain('### Claim 2: A claim with nothing behind it.\n\n_Nothing in the graph backs up or challenges this claim._')
  })

  it('ends with unlinked evidence, methods, and notes', () => {
    expect(md).toContain('## Unlinked evidence (1)\n\n- Stray result.\n  > “stray” (p. 5)')
    expect(md).toContain('## Methods (1)\n\n- Two groups, one slept.\n  > “two groups” (p. 2)\n  - Backs up evidence: Recall rose 20%.')
    expect(md).toContain('## Your notes (1)\n\n- Check the sample size. _(yours)_\n  - Backs up claim 1: Sleep helps memory.')
  })

  it('lists the limitations the authors state', () => {
    const context = {
      summary: 's',
      background: [],
      study: { kind: 'other' as const, question: { text: 'q', source: { page: 1, quote: 'q' } }, design: [], participants: [], groups: [], measures: [] },
      limitations: [{ text: 'Small sample.', source: { page: 9, quote: 'Our sample was small.' } }],
    }
    expect(toMarkdown(graph, { context, date })).toContain(
      '## Limitations the authors state\n\n- Small sample.\n  > “Our sample was small.” (p. 9)\n',
    )
  })

  it('adds the summary when there is an overview', () => {
    const context = {
      summary: 'A short\nsummary.',
      background: [],
      study: { kind: 'other' as const, question: { text: 'q', source: { page: 1, quote: 'q' } }, design: [], participants: [], groups: [], measures: [] },
    }
    expect(toMarkdown(graph, { context, date })).toContain('## Summary\n\nA short summary.\n')
  })
})
