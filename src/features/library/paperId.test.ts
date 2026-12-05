import { describe, expect, it } from 'vitest'
import { adoptOldSaves, annotationsKey, computePaperId, graphKey } from './paperId'

// A Map behind the parts of Storage that adoptOldSaves uses.
function fakeStorage(entries: Record<string, string> = {}) {
  const map = new Map(Object.entries(entries))
  return {
    map,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
  }
}

const pdf = (name: string, text: string, lastModified = 1) =>
  new File([text], name, { type: 'application/pdf', lastModified })

describe('computePaperId', () => {
  it('is the same for the same bytes, whatever the file is called', async () => {
    const a = await computePaperId(pdf('paper.pdf', '%PDF-1.7 same bytes', 1))
    const b = await computePaperId(pdf('paper (1).pdf', '%PDF-1.7 same bytes', 99))
    expect(a).toBe(b)
    expect(a).toMatch(/^[0-9a-f]{16}$/)
  })

  it('differs when the bytes differ', async () => {
    expect(await computePaperId(pdf('p.pdf', 'one'))).not.toBe(await computePaperId(pdf('p.pdf', 'two')))
  })
})

describe('adoptOldSaves', () => {
  const file = pdf('paper.pdf', 'abc', 42)
  const oldKey = 'paper.pdf:3:42'

  it('moves graph edits and highlights from the old name-based keys', () => {
    const storage = fakeStorage({ [`graph:${oldKey}`]: 'G', [`annotations:${oldKey}`]: 'A' })
    adoptOldSaves(file, 'id1', storage)
    expect(Object.fromEntries(storage.map)).toEqual({ [graphKey('id1')]: 'G', [annotationsKey('id1')]: 'A' })
  })

  it('keeps a save that is already under the new key', () => {
    const storage = fakeStorage({ [`graph:${oldKey}`]: 'old', [graphKey('id1')]: 'new' })
    adoptOldSaves(file, 'id1', storage)
    expect(storage.getItem(graphKey('id1'))).toBe('new')
  })

  it('does nothing when there is no old save', () => {
    const storage = fakeStorage({ 'graph:other.pdf:1:1': 'x' })
    adoptOldSaves(file, 'id1', storage)
    expect(Object.fromEntries(storage.map)).toEqual({ 'graph:other.pdf:1:1': 'x' })
  })
})
