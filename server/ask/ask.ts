// Answers a student's question about the paper with Gemini, from the paper's
// own text, citing word-for-word passages (POST /api/ask in server/index.ts).
import type { AskAnswer, AskRequest } from '../../shared/ask.ts'
import { trimPaper } from '../extraction/trimPaper.ts'
import { generateJson } from '../gemini.ts'
import { askSchema, buildAskPrompt, readAnswer } from './prompt.ts'

// Answers the question from the paper's text (references cut, as for extraction).
export async function askPaper(request: AskRequest): Promise<AskAnswer> {
  const { pages } = trimPaper(request.pages)
  const { value } = await generateJson({
    prompt: buildAskPrompt(request, pages),
    schema: askSchema,
    read: readAnswer,
    label: 'ask',
  })
  return value
}
