// Finds a quote inside a rendered pdf.js text layer and returns a DOM Range
// covering it. Both texts are folded (foldText.ts) so ligatures, curly quotes,
// hyphens and line breaks don't get in the way, keeping a map from each folded
// character back to its spot in the DOM.
import { SKIP, fold, foldAll } from './foldText'

type Position = { node: Text; offset: number }

export type QuoteMatch = {
  range: Range
  // false when only part of the quote was found.
  exact: boolean
}

export function findQuote(root: HTMLElement, quote: string): QuoteMatch | null {
  const chars: string[] = []
  const positions: Position[] = []

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node as Text
    for (let i = 0; i < text.data.length; i++) {
      for (const c of fold(text.data[i])) {
        if (SKIP.test(c)) continue
        chars.push(c)
        positions.push({ node: text, offset: i })
      }
    }
  }

  const haystack = chars.join('')
  const needle = foldAll(quote)
  if (!needle) return null

  // Try the whole quote, then its start and end, in case the model
  // paraphrased part of it.
  const SNIPPET = 60
  const attempts: [string, boolean][] = [[needle, true]]
  if (needle.length > SNIPPET * 1.5) {
    attempts.push([needle.slice(0, SNIPPET), false])
    attempts.push([needle.slice(-SNIPPET), false])
  }

  for (const [text, exact] of attempts) {
    const index = haystack.indexOf(text)
    if (index === -1) continue

    const start = positions[index]
    const end = positions[index + text.length - 1]
    const range = document.createRange()
    range.setStart(start.node, start.offset)
    range.setEnd(end.node, end.offset + 1)
    return { range, exact }
  }

  return null
}
