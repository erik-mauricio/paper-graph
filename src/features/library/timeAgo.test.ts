import { describe, expect, it } from 'vitest'
import { timeAgo } from './timeAgo'

const now = Date.UTC(2026, 11, 5, 12)
const ago = (seconds: number) => timeAgo(now - seconds * 1000, now, 'en')

describe('timeAgo', () => {
  it('says "just now" for the last minute', () => {
    expect(ago(0)).toBe('just now')
    expect(ago(59)).toBe('just now')
  })

  it('picks the largest unit that fits', () => {
    expect(ago(5 * 60)).toBe('5 minutes ago')
    expect(ago(3 * 3600)).toBe('3 hours ago')
    expect(ago(24 * 3600)).toBe('yesterday')
    expect(ago(15 * 24 * 3600)).toBe('2 weeks ago')
    expect(ago(400 * 24 * 3600)).toBe('last year')
  })
})
