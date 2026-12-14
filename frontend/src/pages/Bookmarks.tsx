import { Link } from 'react-router'
import { useBookmarkedCards } from '../api/queries'
import { CardGrid, CardSkeletons } from '../components/CardGrid'
import { QueryBoundary } from '../components/QueryBoundary'
import { useBookmarks } from '../hooks/useBookmarks'
import { useDocumentTitle } from '../hooks/useDocumentTitle'

/** The visitor's saved shows. The list of ids lives in their browser; the cards come from one API call. */
export default function Bookmarks() {
  const { ids, toggle } = useBookmarks()
  const query = useBookmarkedCards(ids)
  useDocumentTitle('Bookmarks')

  if (ids.length === 0) {
    return (
      <>
        <h1 className="page-title">Bookmarks</h1>
        <div className="state-box">
          <p>You haven't bookmarked anything yet. Use the bookmark button on any show to keep it here.</p>
          <Link to="/browse" className="btn">Browse anime</Link>
        </div>
      </>
    )
  }

  // Show only what is still bookmarked, in the saved order, so removing a card is instant.
  const byId = new Map(query.data?.map((card) => [card.id, card]))
  const cards = ids.map((id) => byId.get(id)).filter((card) => card !== undefined)
  const missing = query.data && !query.isPlaceholderData ? ids.filter((id) => !byId.has(id)) : []

  return (
    <>
      <h1 className="page-title">Bookmarks</h1>
      <p className="schedule-note">Saved in this browser only. They don't follow you to another device.</p>
      {missing.length > 0 && (
        <p className="state-box" role="status">
          {missing.length} bookmarked {missing.length === 1 ? 'show is' : 'shows are'} no longer available.{' '}
          <button type="button" className="btn" onClick={() => missing.forEach(toggle)}>
            Remove {missing.length === 1 ? 'it' : 'them'}
          </button>
        </p>
      )}
      <QueryBoundary
        isPending={query.isPending}
        error={query.error}
        isFetching={query.isFetching}
        onRetry={() => void query.refetch()}
        isEmpty={cards.length === 0 && missing.length === 0}
        skeleton={<CardSkeletons count={Math.min(ids.length, 12)} />}
        emptyText="Nothing to show."
      >
        <CardGrid items={cards} />
      </QueryBoundary>
    </>
  )
}
