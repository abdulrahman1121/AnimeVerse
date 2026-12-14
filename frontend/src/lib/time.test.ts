import { describe, expect, it } from 'vitest'
import { dayKey, daysOf, formatDayHeading, formatLocalDateTime, formatLocalTime, relativeTime, weekRange } from './time'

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

describe('local time formatting (the tests run in UTC)', () => {
  it('formats an instant for display', () => {
    expect(formatLocalDateTime('2026-12-14T20:00:00Z')).toBe('Mon, Dec 14, 8:00 PM')
    expect(formatLocalTime('2026-12-14T09:05:00Z')).toBe('9:05 AM')
    expect(formatDayHeading(new Date(2026, 11, 14))).toBe('Monday, Dec 14')
  })

  it('returns nothing for a date it cannot read', () => {
    expect(formatLocalDateTime('nope')).toBe('')
    expect(formatLocalTime('')).toBe('')
  })

  it('keys a day by its local calendar date', () => {
    expect(dayKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
  })
})

describe('weekRange', () => {
  it('runs from Monday to the next Monday around a mid-week day', () => {
    const { from, to } = weekRange(0, new Date(2026, 11, 16, 15, 30)) // Wednesday Dec 16
    expect(dayKey(from)).toBe('2026-12-14')
    expect(dayKey(to)).toBe('2026-12-21')
    expect(from.getHours()).toBe(0)
  })

  it('treats Sunday as the last day of its week, not the first of the next', () => {
    expect(dayKey(weekRange(0, new Date(2026, 11, 20, 12)).from)).toBe('2026-12-14')
    expect(dayKey(weekRange(0, new Date(2026, 11, 14, 0, 0)).from)).toBe('2026-12-14') // Monday itself
  })

  it('moves by whole weeks, across a year boundary', () => {
    expect(dayKey(weekRange(1, new Date(2026, 11, 30)).from)).toBe('2027-01-04')
    expect(dayKey(weekRange(-1, new Date(2027, 0, 5)).from)).toBe('2026-12-28')
  })

  it('lists seven consecutive days', () => {
    const days = daysOf(weekRange(0, new Date(2026, 11, 16)))
    expect(days.map(dayKey)).toEqual([
      '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20',
    ])
  })
})
