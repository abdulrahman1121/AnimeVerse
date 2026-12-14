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
