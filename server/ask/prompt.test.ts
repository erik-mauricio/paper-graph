import { describe, expect, it } from 'vitest'
import { BadOutputError } from '../../shared/validateGraph.ts'
import { buildAskPrompt, parseAskRequest, readAnswer } from './prompt.ts'

const pages = [
  { page: 1, text: 'Naps help memory.' },
  { page: 2, text: 'Nappers recalled 18% more.' },
]

describe('parseAskRequest', () => {
  it('accepts pages and a question, trimming the question', () => {
    expect(parseAskRequest({ pages, question: '  Why naps?  ' })).toEqual({ pages, question: 'Why naps?' })
  })

  it('rejects a request without pages or a question', () => {
    expect(parseAskRequest({ question: 'Why?' })).toMatch(/pages/)
    expect(parseAskRequest({ pages: [{ page: 1 }], question: 'Why?' })).toMatch(/pages/)
    expect(parseAskRequest({ pages, question: '   ' })).toMatch(/question/)
    expect(parseAskRequest({ pages, question: 'x'.repeat(1001) })).toMatch(/at most 1000/)
    expect(parseAskRequest(null)).toMatch(/pages/)
  })

  it('keeps a valid focus and drops a broken one', () => {
    const focus = { type: 'claim', label: 'Claim 1', text: 'Naps help.', source: { page: 1, quote: 'Naps help memory.' } }
    expect(parseAskRequest({ pages, question: 'q', focus })).toMatchObject({ focus })
    expect(parseAskRequest({ pages, question: 'q', focus: { ...focus, type: 'boss' } })).not.toHaveProperty('focus')
    // A broken source is dropped, the rest of the focus kept.
    expect(parseAskRequest({ pages, question: 'q', focus: { ...focus, source: { page: 'one' } } })).toMatchObject({
      focus: { type: 'claim', label: 'Claim 1', text: 'Naps help.' },
    })
  })

  it('keeps only the last three well-formed turns of history', () => {
    const turn = (n: number) => ({ question: `q${n}`, answer: `a${n}` })
    const history = [turn(1), turn(2), { question: 'broken' }, turn(3), turn(4)]
    const request = parseAskRequest({ pages, question: 'q', history })
    expect(typeof request !== 'string' && request.history).toEqual([turn(2), turn(3), turn(4)])
  })
})

describe('buildAskPrompt', () => {
  it('puts the focus, the earlier turns, the question, and the paper in order', () => {
    const prompt = buildAskPrompt(
      {
        pages,
        question: 'Why does this matter?',
        focus: { type: 'evidence', label: 'Evidence', text: 'Nappers recalled more.', source: { page: 2, quote: 'Nappers recalled 18% more.' } },
        history: [{ question: 'What is a nap?', answer: 'A short sleep.' }],
      },
      pages,
    )
    const order = [
      'Evidence: Nappers recalled more.',
      'Its quote from the paper (page 2): "Nappers recalled 18% more."',
      'Student: What is a nap?\nYou: A short sleep.',
      'QUESTION: Why does this matter?',
      '--- Page 1 ---\nNaps help memory.',
    ].map((part) => prompt.indexOf(part))
    expect(order.every((at) => at >= 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
  })

  it('leaves out the focus and history sections when there are none', () => {
    const prompt = buildAskPrompt({ pages, question: 'q' }, pages)
    expect(prompt).not.toContain('looking at this part')
    expect(prompt).not.toContain('Earlier in this conversation')
  })
})

describe('readAnswer', () => {
  it('keeps the answer and up to three good citations', () => {
    const source = (page: number) => ({ page, quote: `quote ${page}` })
    const raw = { answer: ' Naps help. ', citations: [source(1), { page: 0, quote: 'bad' }, source(2), source(3), source(4)] }
    expect(readAnswer(raw)).toEqual({ answer: 'Naps help.', citations: [source(1), source(2), source(3)] })
  })

  it('treats missing citations as none', () => {
    expect(readAnswer({ answer: 'The paper does not say.' })).toEqual({ answer: 'The paper does not say.', citations: [] })
  })

  it('rejects an answer with no text', () => {
    expect(() => readAnswer({ answer: '  ', citations: [] })).toThrow(BadOutputError)
    expect(() => readAnswer(null)).toThrow(BadOutputError)
  })
})
