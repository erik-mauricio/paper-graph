import { describe, expect, it } from 'vitest'
import type { GraphNode } from '@shared/graph'
import { sampleGraph } from '@/data/sampleGraph'
import * as edit from './editorState'
import { HISTORY_LIMIT, amend, record, redo, startHistory, undo } from './history'

const start = () => edit.fromAi(sampleGraph)
const note = (id: string): GraphNode => ({ id, type: 'note', text: id, origin: 'user' })
const ids = (s: edit.EditorState) => s.graph.nodes.map((n) => n.id)

describe('history', () => {
  it('undoes and redoes changes in order', () => {
    let h = startHistory(start())
    h = record(h, edit.addNode(h.present, note('u1')))
    h = record(h, edit.addNode(h.present, note('u2')))

    h = undo(h)
    expect(ids(h.present)).toContain('u1')
    expect(ids(h.present)).not.toContain('u2')
    h = undo(h)
    expect(ids(h.present)).not.toContain('u1')

    h = redo(h)
    expect(ids(h.present)).toContain('u1')
    expect(ids(h.present)).not.toContain('u2')
    h = redo(h)
    expect(ids(h.present)).toContain('u2')
  })

  it('does nothing when there is nothing to undo or redo', () => {
    const h = startHistory(start())
    expect(undo(h)).toBe(h)
    expect(redo(h)).toBe(h)
  })

  it('throws away what was undone when a new change is made', () => {
    let h = startHistory(start())
    h = record(h, edit.addNode(h.present, note('u1')))
    h = undo(h)
    h = record(h, edit.addNode(h.present, note('u2')))
    expect(h.future).toEqual([])
    expect(redo(h)).toBe(h)
  })

  it("doesn't record a change that changes nothing", () => {
    const h = startHistory(start())
    const c1 = h.present.positions.c1
    // A drag that ends where it started.
    expect(record(h, edit.moveNode(h.present, 'c1', { ...c1 }))).toBe(h)
  })

  it('amends the current step instead of adding one', () => {
    let h = startHistory(start())
    h = record(h, edit.addNode(h.present, note('u1')))
    h = amend(h, edit.addEdge(h.present, { id: 'l-new', from: 'u1', to: 'c1', relation: 'supports' }))
    expect(h.past).toHaveLength(1)
    h = undo(h)
    expect(ids(h.present)).not.toContain('u1')
    expect(h.present.graph.edges.find((e) => e.id === 'l-new')).toBeUndefined()
  })

  it(`keeps at most ${HISTORY_LIMIT} steps`, () => {
    let h = startHistory(start())
    for (let i = 0; i < HISTORY_LIMIT + 10; i++) h = record(h, edit.addNode(h.present, note(`u${i}`)))
    expect(h.past).toHaveLength(HISTORY_LIMIT)
    // The oldest steps are the ones dropped.
    while (h.past.length) h = undo(h)
    expect(ids(h.present)).toContain('u9')
    expect(ids(h.present)).not.toContain('u10')
  })
})
