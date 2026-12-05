// Checks each node's quote against the paper's text and marks it verified or not
// (and fixes the page number if the quote is on another page).
import type { Fact, GraphNode, PageText, PaperContext, PaperGraph, Source } from '@shared/graph'
import { foldAll } from '@/features/pdf/foldText'

// Each page's folded text, worked out once per page rather than once per quote.
const foldedPages = new WeakMap<PageText, string>()
function foldedText(page: PageText): string {
  let text = foldedPages.get(page)
  if (text === undefined) {
    text = foldAll(page.text)
    foldedPages.set(page, text)
  }
  return text
}

// Checks one quote. If it's on a different page than stated, fixes the page.
// Text is compared the same way "Show in PDF" finds quotes (foldText.ts), so a
// quote marked verified can always be found in the PDF.
export function verifySource(source: Source, pages: PageText[]): Source {
  const quote = foldAll(source.quote)
  if (!quote) return { ...source, verified: false }
  const statedPage = pages.find((p) => p.page === source.page)

  if (statedPage && foldedText(statedPage).includes(quote)) {
    return { ...source, verified: true }
  }

  const actualPage = pages.find((p) => foldedText(p).includes(quote))
  if (actualPage) {
    return { ...source, page: actualPage.page, verified: true }
  }

  return { ...source, verified: false }
}

function verifyNode(node: GraphNode, pages: PageText[]): GraphNode {
  // The user's own notes have nothing to check.
  if (!node.source) return node
  return { ...node, source: verifySource(node.source, pages) }
}

function verifyFacts(facts: Fact[], pages: PageText[]): Fact[] {
  return facts.map((fact) => ({ ...fact, source: verifySource(fact.source, pages) }))
}

function verifyContext(context: PaperContext, pages: PageText[]): PaperContext {
  const { study } = context
  return {
    ...context,
    background: verifyFacts(context.background, pages),
    study: {
      ...study,
      question: { ...study.question, source: verifySource(study.question.source, pages) },
      design: verifyFacts(study.design, pages),
      participants: verifyFacts(study.participants, pages),
      groups: study.groups.map((g) => ({ ...g, source: verifySource(g.source, pages) })),
      measures: verifyFacts(study.measures, pages),
    },
    ...(context.limitations && { limitations: verifyFacts(context.limitations, pages) }),
  }
}

// Marks each quote (in the nodes and the overview) as verified or not by
// searching the paper's text.
export function verifyQuotes(graph: PaperGraph, pages: PageText[]): PaperGraph {
  return {
    ...graph,
    nodes: graph.nodes.map((node) => verifyNode(node, pages)),
    ...(graph.context && { context: verifyContext(graph.context, pages) }),
  }
}
