import { describe, expect, it } from 'vitest'
import { relativeTime } from './time'

const NOW = new Date('2026-12-14T12:00:00Z')

describe('relativeTime', () => {
  it('describes the past', () => {
    expect(relativeTime('2026-12-14T11:59:50Z', NOW)).toBe('just now')
    expect(relativeTime('2026-12-14T11:30:00Z', NOW)).toBe('30 minutes ago')
    expect(relativeTime('2026-12-14T11:00:00Z', NOW)).toBe('1 hour ago')
    expect(relativeTime('2026-12-13T16:00:00Z', NOW)).toBe('20 hours ago')
    expect(relativeTime('2026-12-11T12:00:00Z', NOW)).toBe('3 days ago')
    expect(relativeTime('2026-11-23T12:00:00Z', NOW)).toBe('3 weeks ago')
  })

  it('describes the future', () => {
    expect(relativeTime('2026-12-14T15:00:00Z', NOW)).toBe('in 3 hours')
    expect(relativeTime('2026-12-17T12:00:00Z', NOW)).toBe('in 3 days')
  })

  it('returns nothing for a date it cannot read', () => {
    expect(relativeTime('not a date', NOW)).toBe('')
    expect(relativeTime('', NOW)).toBe('')
  })
})
