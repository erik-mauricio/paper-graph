// The graph as a Markdown outline, for the "Export as Markdown" menu item:
// the summary and stated limitations, each claim (in outline order, 1, 1a, 2, ...) with the evidence
// and sub-claims behind it, then unlinked evidence, methods, and the user's
// notes, in the same order as the List view. Every quote keeps its page number.
import type { GraphNode, PaperContext, PaperGraph } from '@shared/graph'
import { typeLabel } from '@/components/nodeTypes'
import { getClaimLabels, getLinksFrom, getLinksTo, getUnlinkedEvidence } from '@/features/graph/model/graphQueries'
import { relationLabel } from '@/features/graph/model/relations'

type MarkdownOptions = {
  fileName?: string
  // The overview, when the graph itself doesn't carry one (older saves).
  context?: PaperContext
  // When it was exported; a fixed date keeps tests stable.
  date?: Date
}

// One line of text: Markdown would otherwise read line breaks as structure.
const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim()

const capitalize = (text: string) => text[0].toUpperCase() + text.slice(1)

// A node's quote as a blockquote, indented to sit under a list item.
function quoteOf(node: GraphNode, indent = ''): string[] {
  if (!node.source) return []
  const unverified = node.source.verified === false ? ' · not found word-for-word in the PDF' : ''
  const lines = [`${indent}> “${oneLine(node.source.quote)}” (p. ${node.source.page}${unverified})`]
  if (node.source.support === 'partial') {
    lines.push(`${indent}>`, `${indent}> ⚠ Partly supported: ${oneLine(node.source.gap ?? 'the quote backs only part of this.')}`)
  }
  return lines
}

// Marks the user's own nodes, so the export shows what the AI found and what they added.
const yours = (node: GraphNode) => (node.origin === 'user' ? ' _(yours)_' : '')

export function toMarkdown(graph: PaperGraph, options: MarkdownOptions = {}): string {
  const labels = getClaimLabels(graph)
  const label = (node: GraphNode) => typeLabel(node.type, labels.get(node.id))
  const context = graph.context ?? options.context
  const date = (options.date ?? new Date()).toISOString().slice(0, 10)
  const lines: string[] = []
  const blank = () => lines.push('')

  lines.push(`# ${oneLine(graph.title)}`)
  blank()
  lines.push(`_${options.fileName ? `${options.fileName} · ` : ''}Exported from PaperGraph on ${date}_`)

  if (context?.summary) {
    blank()
    lines.push('## Summary', '', oneLine(context.summary))
  }

  if (context?.limitations?.length) {
    blank()
    lines.push('## Limitations the authors state', '')
    for (const fact of context.limitations) {
      lines.push(`- ${oneLine(fact.text)}`, `  > “${oneLine(fact.source.quote)}” (p. ${fact.source.page})`)
    }
  }

  // ---- Claims, each followed by what backs it up or challenges it ----

  const claims = [...labels.keys()]
    .map((id) => graph.nodes.find((n) => n.id === id))
    .filter((n): n is GraphNode => Boolean(n))

  blank()
  lines.push(`## Claims (${claims.length})`)
  for (const claim of claims) {
    blank()
    lines.push(`### ${label(claim)}: ${oneLine(claim.text)}${yours(claim)}`)
    const quote = quoteOf(claim)
    if (quote.length) lines.push('', ...quote)

    const links = getLinksTo(graph, claim.id)
    blank()
    if (!links.length) {
      lines.push('_Nothing in the graph backs up or challenges this claim._')
      continue
    }
    for (const { edge, node } of links) {
      lines.push(`- **${capitalize(relationLabel(edge.relation, 'claim'))}** ${label(node).toLowerCase()}: ${oneLine(node.text)}${yours(node)}`)
      // Sub-claims get their own heading below; their quote goes there.
      if (node.type === 'claim') continue
      lines.push(...quoteOf(node, '  '))
      // What backs up the evidence itself (usually the method that produced it).
      for (const inner of getLinksTo(graph, node.id)) {
        lines.push(`  - ${capitalize(relationLabel(inner.edge.relation, 'claim'))} ${label(inner.node).toLowerCase()}: ${oneLine(inner.node.text)}${yours(inner.node)}`)
      }
    }
  }

  // ---- Everything else, as in the List view ----

  function section(title: string, nodes: GraphNode[], showLinks = false) {
    if (!nodes.length) return
    blank()
    lines.push(`## ${title} (${nodes.length})`)
    for (const node of nodes) {
      blank()
      lines.push(`- ${oneLine(node.text)}${yours(node)}`)
      lines.push(...quoteOf(node, '  '))
      if (!showLinks) continue
      for (const { edge, node: target } of getLinksFrom(graph, node.id)) {
        lines.push(`  - ${capitalize(relationLabel(edge.relation, 'evidence'))} ${label(target).toLowerCase()}: ${oneLine(target.text)}`)
      }
    }
  }

  section('Unlinked evidence', getUnlinkedEvidence(graph))
  section('Methods', graph.nodes.filter((n) => n.type === 'method'), true)
  section('Your notes', graph.nodes.filter((n) => n.type === 'note'), true)

  return lines.join('\n') + '\n'
}
