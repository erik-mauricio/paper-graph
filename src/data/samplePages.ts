// Page text for the sample paper (/?sample), so features that read the paper,
// like Ask, work without a PDF. Each page is just the sample's quotes from that
// page, so every quote in the sample is found where it says it is.
import type { PageText, Source } from '@shared/graph'
import { sampleGraph } from './sampleGraph'

function allSources(): Source[] {
  const context = sampleGraph.context
  const facts: { source: Source }[] = context
    ? [
        ...context.background,
        context.study.question,
        ...context.study.design,
        ...context.study.participants,
        ...context.study.groups,
        ...context.study.measures,
        ...(context.limitations ?? []),
      ]
    : []
  return [...sampleGraph.nodes.flatMap((n) => (n.source ? [n.source] : [])), ...facts.map((f) => f.source)]
}

function buildPages(): PageText[] {
  const sources = allSources()
  const pageCount = Math.max(...sources.map((s) => s.page))
  return Array.from({ length: pageCount }, (_, i) => ({
    page: i + 1,
    text: [...new Set(sources.filter((s) => s.page === i + 1).map((s) => s.quote))].join('\n'),
  }))
}

export const samplePages: PageText[] = buildPages()
