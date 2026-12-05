import { describe, expect, it } from 'vitest'
import { sampleGraph } from '@/data/sampleGraph'
import { fromAi } from '@/features/graph/editor/editorState'
import { makeBackup, readBackup } from './backup'

describe('graph backups', () => {
  const state = { ...fromAi(sampleGraph), edited: true }

  it('round-trips the editor state and the paper it came from', () => {
    const text = JSON.stringify(makeBackup(state, 'abc123', new Date('2026-12-05T00:00:00Z')))
    expect(readBackup(text)).toEqual({ ok: true, state, paperId: 'abc123', title: sampleGraph.title })
  })

  it('rejects files that are not JSON or not a backup', () => {
    expect(readBackup('%PDF-1.7')).toMatchObject({ ok: false, error: expect.stringMatching(/isn't JSON/) })
    expect(readBackup('{"nodes": []}')).toMatchObject({ ok: false, error: expect.stringMatching(/isn't a PaperGraph backup/) })
  })

  it('rejects a backup whose state is damaged', () => {
    const broken = { ...makeBackup(state, 'abc'), state: { version: 2, graph: {} } }
    expect(readBackup(JSON.stringify(broken))).toMatchObject({ ok: false, error: expect.stringMatching(/damaged/) })
  })
})
