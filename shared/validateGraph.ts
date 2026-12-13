// Checks a graph from the model before anything uses it. The JSON schema makes
// a bad shape unlikely, but not impossible: a node with no text or an unknown
// type, a duplicate id, or a malformed overview would otherwise break the app.
// Bad items are dropped; a graph with nothing usable left throws
// BadOutputError, so server/extraction/gemini.ts can try another model.
import type { Fact, GraphEdge, GraphNode, PaperContext, PaperGraph, Source, StudyGroup, Support } from './graph.ts'
import { removeBrokenEdges } from './graphSchema.ts'

// The model answered, but not with a graph we can use. The message is shown
// to the user; the reason is for the server log.
export class BadOutputError extends Error {
  readonly reason: string
  constructor(reason: string) {
    super("The AI model's answer couldn't be read. Please try again.")
    this.name = 'BadOutputError'
    this.reason = reason
  }
}

type Obj = Record<string, unknown>

const isObject = (value: unknown): value is Obj =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== ''

const NODE_TYPES = ['claim', 'evidence', 'method'] as const
const RELATIONS = ['supports', 'contradicts'] as const
const STUDY_KINDS = ['experiment', 'observational', 'computational', 'review', 'theoretical', 'other'] as const
const GROUP_ROLES = ['control', 'treatment', 'comparison'] as const
const SUPPORT = ['full', 'partial'] as const satisfies readonly Support[]

const oneOf = <T extends string>(options: readonly T[], value: unknown): value is T =>
  options.includes(value as T)

// A page number and a non-empty quote, or null. Also checks the citations in
// answers to questions (server/ask/ask.ts).
export function toSource(value: unknown): Source | null {
  if (!isObject(value) || !isText(value.quote)) return null
  const page = value.page
  if (typeof page !== 'number' || !Number.isInteger(page) || page < 1) return null
  return { page, quote: value.quote }
}

// A node's support rating and gap, if the model gave usable ones. A bad rating
// is dropped, not the node; a gap is kept only on a partial rating.
function toSupport(value: Obj): Pick<Source, 'support' | 'gap'> {
  if (!oneOf(SUPPORT, value.support)) return {}
  if (value.support === 'partial' && isText(value.gap)) return { support: 'partial', gap: value.gap.trim() }
  return { support: value.support }
}

function toNode(value: unknown): GraphNode | null {
  if (!isObject(value) || !isText(value.id) || !isText(value.text) || !oneOf(NODE_TYPES, value.type)) return null
  const source = toSource(value.source)
  const rated = source && isObject(value.source) ? { ...source, ...toSupport(value.source) } : null
  return { id: value.id, type: value.type, text: value.text, ...(rated && { source: rated }) }
}

function toEdge(value: unknown): GraphEdge | null {
  if (!isObject(value) || !isText(value.id) || !isText(value.from) || !isText(value.to)) return null
  if (!oneOf(RELATIONS, value.relation) || value.from === value.to) return null
  return { id: value.id, from: value.from, to: value.to, relation: value.relation }
}

function toFact(value: unknown): Fact | null {
  if (!isObject(value) || !isText(value.text)) return null
  const source = toSource(value.source)
  return source && { text: value.text, source }
}

function toGroup(value: unknown): StudyGroup | null {
  if (!isObject(value) || !isText(value.name) || !oneOf(GROUP_ROLES, value.role)) return null
  const source = toSource(value.source)
  if (!source) return null
  return { name: value.name, role: value.role, description: isText(value.description) ? value.description : '', source }
}

// Keeps the items that pass, in order.
function listOf<T>(value: unknown, parse: (item: unknown) => T | null): T[] {
  if (!Array.isArray(value)) return []
  return value.map(parse).filter((item): item is T => item !== null)
}

// Keeps only the first item with each id.
function uniqueById<T extends { id: string }>(items: T[]): T[] {
  const seen = new Set<string>()
  return items.filter((item) => !seen.has(item.id) && seen.add(item.id))
}

// The overview is optional (old graphs don't have one), so a broken one is
// dropped rather than failing the whole graph. Its lists keep only good facts.
function toContext(value: unknown): PaperContext | undefined {
  if (!isObject(value) || !isText(value.summary) || !isObject(value.study)) return undefined
  const study = value.study
  const question = toFact(study.question)
  if (!question) return undefined

  return {
    summary: value.summary,
    ...(isText(value.topic) && { topic: value.topic }),
    background: listOf(value.background, toFact),
    study: {
      kind: oneOf(STUDY_KINDS, study.kind) ? study.kind : 'other',
      question,
      design: listOf(study.design, toFact),
      participants: listOf(study.participants, toFact),
      groups: listOf(study.groups, toGroup),
      measures: listOf(study.measures, toFact),
    },
    // Kept missing (not empty) when absent, so "the paper states none" and
    // "not extracted" stay different.
    ...(Array.isArray(value.limitations) && { limitations: listOf(value.limitations, toFact) }),
  }
}

// Returns a clean PaperGraph built from the model's parsed JSON, or throws
// BadOutputError if there's no usable graph in it.
export function validateGraph(raw: unknown): PaperGraph {
  if (!isObject(raw) || !Array.isArray(raw.nodes)) throw new BadOutputError('no list of nodes')

  const nodes = uniqueById(listOf(raw.nodes, toNode))
  if (!nodes.some((node) => node.type === 'claim')) throw new BadOutputError('no usable claims')

  const context = toContext(raw.context)
  return removeBrokenEdges({
    title: isText(raw.title) ? raw.title.trim() : 'Untitled paper',
    nodes,
    edges: uniqueById(listOf(raw.edges, toEdge)),
    ...(context && { context }),
  })
}
