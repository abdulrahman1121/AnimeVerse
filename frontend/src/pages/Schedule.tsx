import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useSchedule } from '../api/queries'
import type { EpisodeEntry } from '../api/types'
import { AnimeCard } from '../components/AnimeCard'
import { CardSkeletons } from '../components/CardGrid'
import { QueryBoundary } from '../components/QueryBoundary'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { episodeChip } from '../lib/anime'
import { dayKey, daysOf, formatDayHeading, formatLocalTime, weekRange } from '../lib/time'
import './schedule.css'

const MIN_OFFSET = -4
const MAX_OFFSET = 4

function readOffset(search: URLSearchParams): number {
  const n = Number.parseInt(search.get('week') ?? '0', 10)
  return Number.isFinite(n) ? Math.min(MAX_OFFSET, Math.max(MIN_OFFSET, n)) : 0
}

/** Groups episodes by the visitor's local calendar day. */
function groupByDay(entries: EpisodeEntry[]): Map<string, EpisodeEntry[]> {
  const groups = new Map<string, EpisodeEntry[]>()
  for (const entry of entries) {
    const key = dayKey(new Date(entry.airingAt))
    groups.set(key, [...(groups.get(key) ?? []), entry])
  }
  return groups
}

/** The weekly release schedule: one block per weekday, in the visitor's own time zone. */
export default function Schedule() {
  const [search, setSearch] = useSearchParams()
  const offset = readOffset(search)
  const [now] = useState(() => new Date()) // fixed for this visit, so the week doesn't shift while the page is open
  const range = weekRange(offset, now)
  const query = useSchedule(range.from.toISOString(), range.to.toISOString())
  useDocumentTitle('Release schedule')

  const go = (next: number) => setSearch(next === 0 ? {} : { week: String(next) })
  const days = daysOf(range)
  const grouped = groupByDay(query.data ?? [])
  const today = dayKey(now)
  const label = `${formatDayHeading(days[0])} – ${formatDayHeading(days[6])}`
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone

  return (
    <div>
      <h1 className="page-title">Release schedule</h1>
      <div className="week-nav">
        <button type="button" className="btn" onClick={() => go(offset - 1)} disabled={offset <= MIN_OFFSET}>
          ← Previous week
        </button>
        <strong aria-live="polite">{offset === 0 ? `This week · ${label}` : label}</strong>
        <button type="button" className="btn" onClick={() => go(offset + 1)} disabled={offset >= MAX_OFFSET}>
          Next week →
        </button>
        {offset !== 0 && (
          <button type="button" className="btn btn-quiet" onClick={() => go(0)}>
            This week
          </button>
        )}
      </div>
      <p className="schedule-note">
        Times are shown in your local time{timeZone ? ` (${timeZone})` : ''}. Air times come from AniList and can change.
        Episodes are known about two weeks ahead.
      </p>

      <QueryBoundary
        isPending={query.isPending}
        error={query.error}
        isFetching={query.isFetching}
        onRetry={() => void query.refetch()}
        isEmpty={false}
        skeleton={<CardSkeletons count={10} />}
        emptyText=""
      >
        {days.map((day) => {
          const key = dayKey(day)
          const entries = grouped.get(key) ?? []
          return (
            <section key={key} className="schedule-day" aria-labelledby={`day-${key}`}>
              <h2 id={`day-${key}`} className={key === today ? 'is-today' : ''}>
                {formatDayHeading(day)}
                {key === today && <span className="today-tag">Today</span>}
              </h2>
              {entries.length === 0 ? (
                <p className="state-empty">No episodes listed.</p>
              ) : (
                <div className="card-grid">
                  {entries.map((entry) => (
                    <AnimeCard
                      key={`${entry.anime.id}-${entry.episode}`}
                      anime={entry.anime}
                      chip={episodeChip(entry.episode)}
                      note={`${formatLocalTime(entry.airingAt)}${new Date(entry.airingAt) <= now ? ' · aired' : ''}`}
                    />
                  ))}
                </div>
              )}
            </section>
          )
        })}
        {offset !== 0 && <p className="schedule-note"><Link to="/schedule">Back to this week</Link></p>}
      </QueryBoundary>
    </div>
  )
}
