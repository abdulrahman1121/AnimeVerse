import { useBrowse, type BrowseParams } from '../api/queries'
import type { AnimeCard as AnimeCardData } from '../api/types'
import { AnimeCard } from './AnimeCard'
import { QueryBoundary } from './QueryBoundary'
import './cards.css'

export function CardSkeletons({ count = 12 }: { count?: number }) {
  return (
    <div className="card-grid" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <div className="skeleton-card" key={i}>
          <div className="skeleton skeleton-poster" />
          <div className="skeleton skeleton-line" />
          <div className="skeleton skeleton-line short" />
        </div>
      ))}
    </div>
  )
}

export function CardGrid({ items }: { items: AnimeCardData[] }) {
  return (
    <div className="card-grid">
      {items.map((anime) => (
        <AnimeCard key={anime.id} anime={anime} />
      ))}
    </div>
  )
}

/** A grid of one browse query, with its loading, error and empty states. */
export function BrowseGrid({ params, emptyText }: { params: BrowseParams; emptyText: string }) {
  const query = useBrowse(params)
  return (
    <QueryBoundary
      isPending={query.isPending}
      error={query.error}
      isFetching={query.isFetching}
      onRetry={() => void query.refetch()}
      isEmpty={query.data?.items.length === 0}
      skeleton={<CardSkeletons count={params.size ?? 12} />}
      emptyText={emptyText}
    >
      {query.data && <CardGrid items={query.data.items} />}
    </QueryBoundary>
  )
}
