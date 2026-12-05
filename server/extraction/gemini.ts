// Builds the graph with Gemini: trims the paper, asks for a graph that follows
// graphSchema, and checks the answer with validateGraph (an unusable answer
// moves on to the next model; see ../gemini.ts). Used by server/index.ts.
import type { PageText, PaperGraph } from '../../shared/graph.ts'
import { graphSchema } from '../../shared/graphSchema.ts'
import { validateGraph } from '../../shared/validateGraph.ts'
import { generateJson } from '../gemini.ts'
import { buildPrompt } from './prompt.ts'
import { trimPaper } from './trimPaper.ts'

export type ExtractResult = {
  graph: PaperGraph
  model: string
}

// Asks Gemini to turn the paper's text into a claims-and-evidence graph.
export async function extractGraph(pages: PageText[]): Promise<ExtractResult> {
  const trimmed = trimPaper(pages)
  const saved = 1 - trimmed.charsAfter / Math.max(trimmed.charsBefore, 1)
  console.log(
    `[trim] ${trimmed.charsBefore} → ${trimmed.charsAfter} chars (-${Math.round(saved * 100)}%) · ` +
      (trimmed.referencesPage
        ? `references cut from page ${trimmed.referencesPage}`
        : 'no references heading found'),
  )

  const { value, model } = await generateJson({
    prompt: buildPrompt(trimmed.pages),
    schema: graphSchema,
    read: validateGraph,
    label: `${pages.length} pages`,
  })
  return { graph: value, model }
}
