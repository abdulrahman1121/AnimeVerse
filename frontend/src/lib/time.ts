const UNITS: [limit: number, seconds: number, name: string][] = [
  [60, 1, 'second'],
  [3600, 60, 'minute'],
  [86400, 3600, 'hour'],
  [604800, 86400, 'day'],
]

/**
 * "20 hours ago", "in 3 days", "just now". `now` is a parameter so tests don't depend on the clock.
 * Returns an empty string for a date it can't read, so a bad value never shows "NaN days ago".
 */
export function relativeTime(iso: string, now: Date = new Date()): string {
  const target = new Date(iso).getTime()
  if (Number.isNaN(target)) return ''
  const diff = Math.round((target - now.getTime()) / 1000) // negative = past
  const abs = Math.abs(diff)
  if (abs < 45) return 'just now'
  for (const [limit, seconds, name] of UNITS) {
    if (abs < limit) {
      const n = Math.max(1, Math.round(abs / seconds))
      const label = `${n} ${name}${n === 1 ? '' : 's'}`
      return diff < 0 ? `${label} ago` : `in ${label}`
    }
  }
  const weeks = Math.max(1, Math.round(abs / 604800))
  const label = `${weeks} week${weeks === 1 ? '' : 's'}`
  return diff < 0 ? `${label} ago` : `in ${label}`
}

const LOCALE = 'en-US'

/** "Mon, Dec 14, 8:00 PM" in the visitor's own time zone. Empty for a date it can't read. */
export function formatLocalDateTime(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return new Intl.DateTimeFormat(LOCALE, {
    weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  }).format(d)
}

/** "8:00 PM" in the visitor's own time zone. */
export function formatLocalTime(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return new Intl.DateTimeFormat(LOCALE, { hour: 'numeric', minute: '2-digit' }).format(d)
}

/** "Monday, Dec 14" for a date. */
export function formatDayHeading(d: Date): string {
  return new Intl.DateTimeFormat(LOCALE, { weekday: 'long', month: 'short', day: 'numeric' }).format(d)
}

/** A key for "which local calendar day", e.g. "2026-12-14". Using local getters keeps midnight where the visitor sees it. */
export function dayKey(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/**
 * Monday 00:00 to the next Monday 00:00 in the visitor's time zone, `offsetWeeks` weeks from the
 * week containing `now`. Built from calendar fields (not by adding 7 x 24 hours), so it stays
 * correct across a daylight-saving change.
 */
export function weekRange(offsetWeeks: number, now: Date = new Date()): { from: Date; to: Date } {
  const daysSinceMonday = (now.getDay() + 6) % 7
  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysSinceMonday + offsetWeeks * 7)
  const to = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 7)
  return { from, to }
}

/** The seven local days of a week range, Monday first. */
export function daysOf(range: { from: Date }): Date[] {
  return Array.from({ length: 7 }, (_, i) => new Date(range.from.getFullYear(), range.from.getMonth(), range.from.getDate() + i))
}
