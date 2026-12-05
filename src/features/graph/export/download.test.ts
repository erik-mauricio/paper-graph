import { describe, expect, it } from 'vitest'
import { fileBaseName } from './download'

describe('fileBaseName', () => {
  it('turns a title into a short, safe file name', () => {
    expect(fileBaseName('Sleep & Memory: A Study')).toBe('sleep-memory-a-study')
    expect(fileBaseName('Über café naïveté')).toBe('uber-cafe-naivete')
  })

  it('cuts long titles at the last whole word', () => {
    expect(fileBaseName('Sleep Duration and Memory Consolidation in Undergraduate Students')).toBe(
      'sleep-duration-and-memory-consolidation-in-undergraduate',
    )
    expect(fileBaseName('x'.repeat(80))).toBe('x'.repeat(60))
  })

  it('falls back when the title has no usable characters', () => {
    expect(fileBaseName('???')).toBe('paper-graph')
  })
})
