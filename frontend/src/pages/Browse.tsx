import { useEffect, useRef } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useBrowse, useGenres } from '../api/queries'
import type { BrowseScope, BrowseSort } from '../api/types'
import { CardGrid, CardSkeletons } from '../components/CardGrid'
import { Pager } from '../components/Pager'
import { QueryBoundary } from '../components/QueryBoundary'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { defaultSort, FORMATS, PAGE_SIZE, readView, toApiParams, writeView, type BrowseView } from '../lib/browseParams'
import './browse.css'

const SCOPE_LABEL: Record<BrowseScope, string> = {
  ALL: 'All',
  AIRING: 'Airing now',
  FINISHED: 'Finished this year',
  UPCOMING: 'Upcoming',
}
const SORT_LABEL: Record<BrowseSort, string> = {
  POPULARITY: 'Most popular',
  SCORE: 'Top rated',
  NEWEST: 'Newest premiere',
  SOONEST: 'Soonest premiere',
  RECENTLY_ENDED: 'Recently ended',
  TITLE: 'Title A–Z',
}
const FORMAT_LABEL: Record<string, string> = {
  TV: 'TV', MOVIE: 'Movie', OVA: 'OVA', ONA: 'ONA', SPECIAL: 'Special', TV_SHORT: 'TV Short',
}
const LETTERS = ['#', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']

/**
 * Browse, search and A-Z in one page. The address bar is the single source of truth
 * (?q=&scope=&genre=&format=&letter=&sort=&page=), so every result page can be bookmarked,
 * shared and reached with the back button.
 */
export default function Browse() {
  const [search, setSearch] = useSearchParams()
  const view = readView(search)
  const genres = useGenres()
  const query = useBrowse(toApiParams(view))

  useDocumentTitle(view.q ? `Search: ${view.q}` : 'Browse anime')

  // Changing a filter returns to page 1; changing the page keeps the filters.
  const update = (changes: Partial<BrowseView>) => {
    const next = { ...view, page: 0, ...changes }
    // If the visitor never picked an order (it is still the natural one for the old group or
    // letter), follow the natural order of the new group or letter.
    if (!('sort' in changes) && view.sort === defaultSort(view.scope, view.letter)) {
      next.sort = defaultSort(next.scope, next.letter)
    }
    setSearch(writeView(next))
  }

  // After moving to another page, start at the top of the results.
  const top = useRef<HTMLDivElement>(null)
  const firstRender = useRef(true)
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    top.current?.scrollIntoView?.({ block: 'start' })
  }, [view.page])

  const filtered = view.q || view.genre || view.format || view.letter || view.scope !== 'ALL'
  const total = query.data?.totalItems

  return (
    <div ref={top}>
      <h1 className="page-title">{view.q ? `Search results for “${view.q}”` : 'Browse anime'}</h1>

      <form className="browse-filters" onSubmit={(e) => e.preventDefault()} aria-label="Filters">
        <label>
          <span>Status</span>
          <select value={view.scope} onChange={(e) => update({ scope: e.target.value as BrowseScope })}>
            {(Object.keys(SCOPE_LABEL) as BrowseScope[]).map((s) => (
              <option key={s} value={s}>{SCOPE_LABEL[s]}</option>
            ))}
          </select>
        </label>
        <label>
          <span>Genre</span>
          <select value={view.genre} onChange={(e) => update({ genre: e.target.value })} disabled={genres.isError}>
            <option value="">{genres.isError ? 'Unavailable' : 'All genres'}</option>
            {genres.data?.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        </label>
        <label>
          <span>Type</span>
          <select value={view.format} onChange={(e) => update({ format: e.target.value })}>
            <option value="">All types</option>
            {FORMATS.map((f) => <option key={f} value={f}>{FORMAT_LABEL[f]}</option>)}
          </select>
        </label>
        <label>
          <span>Order</span>
          <select value={view.sort} onChange={(e) => update({ sort: e.target.value as BrowseSort })}>
            {(Object.keys(SORT_LABEL) as BrowseSort[]).map((s) => (
              <option key={s} value={s}>{SORT_LABEL[s]}</option>
            ))}
          </select>
        </label>
      </form>

      <nav className="letters" aria-label="Filter by first letter">
        <button type="button" className={view.letter === '' ? 'is-active' : ''} onClick={() => update({ letter: '' })}>
          All
        </button>
        {LETTERS.map((l) => (
          <button
            type="button"
            key={l}
            className={view.letter === l ? 'is-active' : ''}
            aria-pressed={view.letter === l}
            onClick={() => update({ letter: view.letter === l ? '' : l })}
          >
            {l}
          </button>
        ))}
      </nav>

      <p className="result-count" role="status">
        {total === undefined ? '' : `${total} ${total === 1 ? 'result' : 'results'}`}
        {query.isFetching && !query.isPending ? ' · updating…' : ''}
      </p>

      <div className={query.isPlaceholderData ? 'is-stale' : ''}>
        <QueryBoundary
          isPending={query.isPending}
          error={query.error}
          isFetching={query.isFetching}
          onRetry={() => void query.refetch()}
          isEmpty={query.data?.items.length === 0}
          skeleton={<CardSkeletons count={PAGE_SIZE} />}
          emptyText={filtered ? 'No anime match these filters.' : 'There is nothing to show yet.'}
        >
          {query.data && <CardGrid items={query.data.items} />}
        </QueryBoundary>
        {query.data?.items.length === 0 && filtered && (
          <p className="state-box">
            <Link to="/browse" className="btn">Clear all filters</Link>
          </p>
        )}
      </div>

      {query.data && <Pager page={view.page} totalPages={query.data.totalPages} onChange={(page) => update({ page })} />}
    </div>
  )
}
