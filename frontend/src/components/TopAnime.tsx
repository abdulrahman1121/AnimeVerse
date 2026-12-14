import { useState } from 'react'
import { Link } from 'react-router'
import type { BrowseScope } from '../api/types'
import { useBrowse } from '../api/queries'
import { displayTitle } from '../lib/anime'
import { Poster } from './Poster'
import { QueryBoundary } from './QueryBoundary'
import './sidebar.css'

const TABS: [BrowseScope, string][] = [
  ['AIRING', 'Airing'],
  ['FINISHED', 'Finished'],
  ['ALL', 'All'],
]

/** Best-rated shows (AniList's average score), switchable between airing, finished and everything. */
export function TopAnime() {
  const [scope, setScope] = useState<BrowseScope>('AIRING')
  const query = useBrowse({ scope, sort: 'SCORE', size: 10 })
  const rated = query.data?.items.filter((a) => a.averageScore !== null) ?? []

  return (
    <section className="widget" aria-labelledby="top-anime-title">
      <h2 id="top-anime-title" className="widget-title">
        Top anime
      </h2>
      <div className="tabs" role="tablist" aria-label="Top anime group">
        {TABS.map(([value, label]) => (
          <button
            type="button"
            role="tab"
            key={value}
            aria-selected={scope === value}
            className={scope === value ? 'is-active' : ''}
            onClick={() => setScope(value)}
          >
            {label}
          </button>
        ))}
      </div>
      <QueryBoundary
        isPending={query.isPending}
        error={query.error}
        isFetching={query.isFetching}
        onRetry={() => void query.refetch()}
        isEmpty={rated.length === 0}
        skeleton={<div className="skeleton top-skeleton" />}
        emptyText="No rated shows here yet."
      >
        <ol className="top-list" role="tabpanel">
          {rated.map((anime, i) => (
            <li key={anime.id}>
              <span className="top-rank">{i + 1}</span>
              <Link to={`/anime/${anime.id}`} className="top-item">
                <span className="top-thumb">
                  <Poster src={anime.coverImageUrl} title={displayTitle(anime)} />
                </span>
                <span className="top-text">
                  <span className="top-title">{displayTitle(anime)}</span>
                  <span className="top-genres">{anime.genres.slice(0, 3).join(', ')}</span>
                </span>
                <span className="top-score">★ {anime.averageScore}</span>
              </Link>
            </li>
          ))}
        </ol>
      </QueryBoundary>
    </section>
  )
}
