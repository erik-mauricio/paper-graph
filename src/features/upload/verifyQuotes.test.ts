import { describe, expect, it } from 'vitest'
import type { PaperGraph } from '@shared/graph'
import { verifyQuotes } from './verifyQuotes'

// Page text as it arrives here: already cleaned by cleanPages, so "text-\nbased"
// has been joined into "textbased".
const pages = [
  { page: 1, text: 'We present a system that converts textbased\nresponses into diagrams.' },
  { page: 2, text: 'It reaches an Fscore of 97.24% after one round.' },
]

function graphWith(quote: string, page: number): PaperGraph {
  return { title: 't', edges: [], nodes: [{ id: 'n', type: 'claim', text: 't', source: { page, quote } }] }
}

describe('verifyQuotes', () => {
  it('ignores hyphens, dashes, and line breaks when matching', () => {
    const result = verifyQuotes(graphWith('converts text-based responses into diagrams', 1), pages)
    expect(result.nodes[0].source?.verified).toBe(true)
  })

  it('matches "F-score" against text where the PDF joined it as "Fscore"', () => {
    const result = verifyQuotes(graphWith('an F-score of 97.24%', 2), pages)
    expect(result.nodes[0].source?.verified).toBe(true)
  })

  it('fixes the page number when the quote is on another page', () => {
    const result = verifyQuotes(graphWith('an Fscore of 97.24%', 1), pages)
    expect(result.nodes[0].source).toMatchObject({ page: 2, verified: true })
  })

  it('matches a quote against text with a ligature character, as "Show in PDF" does', () => {
    // The PDF has the single "ﬁ" ligature; the model writes "fi".
    const ligature = [{ page: 1, text: 'The ﬁrst result was signiﬁcant.' }]
    const result = verifyQuotes(graphWith('The first result was significant.', 1), ligature)
    expect(result.nodes[0].source?.verified).toBe(true)
  })

  it('ignores spacing differences between the quote and the PDF text', () => {
    const spaced = [{ page: 1, text: 'accuracy of 9 1 . 2 %\non the test set' }]
    const result = verifyQuotes(graphWith('accuracy of 91.2% on the test set', 1), spaced)
    expect(result.nodes[0].source?.verified).toBe(true)
  })

  it('matches curly quotes against straight ones', () => {
    const curly = [{ page: 1, text: 'the so-called “gold standard”' }]
    const result = verifyQuotes(graphWith('the so-called "gold standard"', 1), curly)
    expect(result.nodes[0].source?.verified).toBe(true)
  })

  it('does not count an empty quote as verified', () => {
    const result = verifyQuotes(graphWith('  ', 1), pages)
    expect(result.nodes[0].source?.verified).toBe(false)
  })

  it('flags quotes that are not in the paper', () => {
    const result = verifyQuotes(graphWith('a sentence the paper never says', 1), pages)
    expect(result.nodes[0].source?.verified).toBe(false)
  })

  it('leaves notes without a source alone', () => {
    const graph: PaperGraph = { title: 't', edges: [], nodes: [{ id: 'u', type: 'note', text: 'my note' }] }
    expect(verifyQuotes(graph, pages).nodes[0]).toEqual(graph.nodes[0])
  })

  it('checks the quotes in the overview and study design too', () => {
    const fact = (quote: string, page: number) => ({ text: 't', source: { page, quote } })
    const graph: PaperGraph = {
      title: 't',
      nodes: [],
      edges: [],
      context: {
        summary: 's',
        background: [fact('converts text-based responses', 1)],
        study: {
          kind: 'experiment',
          question: fact('an Fscore of 97.24%', 1),
          design: [],
          participants: [],
          groups: [{ name: 'g', role: 'control', description: 'd', source: { page: 1, quote: 'not in the paper' } }],
          measures: [],
        },
      },
    }
    const { context } = verifyQuotes(graph, pages)
    expect(context?.background[0].source.verified).toBe(true)
    expect(context?.study.question.source).toMatchObject({ page: 2, verified: true })
    expect(context?.study.groups[0].source.verified).toBe(false)
  })

  it("checks the quotes in the authors' stated limitations", () => {
    const study = {
      kind: 'other' as const,
      question: { text: 't', source: { page: 1, quote: 'converts' } },
      design: [],
      participants: [],
      groups: [],
      measures: [],
    }
    const graph: PaperGraph = {
      title: 't',
      nodes: [],
      edges: [],
      context: {
        summary: 's',
        background: [],
        study,
        limitations: [
          { text: 't', source: { page: 1, quote: 'an Fscore of 97.24%' } },
          { text: 't', source: { page: 1, quote: 'not in the paper' } },
        ],
      },
    }
    const limitations = verifyQuotes(graph, pages).context?.limitations
    expect(limitations?.map((f) => f.source)).toMatchObject([
      { page: 2, verified: true },
      { page: 1, verified: false },
    ])
  })
})
