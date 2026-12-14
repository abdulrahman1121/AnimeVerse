import { Link, useParams } from 'react-router'
import { useDetail } from '../api/queries'
import type { AnimeDetail, EpisodeSlot } from '../api/types'
import { BookmarkButton } from '../components/BookmarkButton'
import { StarIcon } from '../components/Icons'
import { Poster } from '../components/Poster'
import { QueryBoundary } from '../components/QueryBoundary'
import { Section } from '../components/Section'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { displayTitle } from '../lib/anime'
import { formatLocalDateTime, relativeTime } from '../lib/time'
import NotFound from './NotFound'
import './detail.css'

function released(d: AnimeDetail): string | null {
  if (d.startDate && d.endDate) return `${d.startDate} to ${d.endDate}`
  return d.startDate
}

function Fact({ label, value }: { label: string; value: string | null }) {
  if (!value) return null
  return (
    <div className="fact">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  )
}

function NextEpisode({ slot }: { slot: EpisodeSlot }) {
  return (
    <p className="next-episode">
      <strong>Episode {slot.episode}</strong> airs {relativeTime(slot.airingAt)}
      <span> · {formatLocalDateTime(slot.airingAt)}</span>
    </p>
  )
}

function Timeline({ timeline }: { timeline: EpisodeSlot[] }) {
  const newestFirst = [...timeline].reverse()
  return (
    <ol className="timeline">
      {newestFirst.map((slot) => (
        <li key={slot.episode} className={slot.aired ? 'is-aired' : 'is-upcoming'}>
          <span className="tl-ep">Episode {slot.episode}</span>
          <span className="tl-when">{formatLocalDateTime(slot.airingAt)}</span>
          <span className="tl-state">{slot.aired ? 'Aired' : 'Upcoming'}</span>
        </li>
      ))}
    </ol>
  )
}

function DetailView({ anime }: { anime: AnimeDetail }) {
  const title = displayTitle(anime)
  useDocumentTitle(title)
  const alt = anime.titleEnglish && anime.titleEnglish !== anime.titleRomaji ? anime.titleRomaji : null
  return (
    <article className="detail">
      {anime.bannerImageUrl && (
        <div className="detail-banner" style={{ backgroundImage: `url("${anime.bannerImageUrl}")` }} aria-hidden="true" />
      )}
      <div className="detail-head">
        <div className="detail-poster">
          <Poster src={anime.coverImageUrl} title={title} eager />
          <div className="detail-rating">
            {anime.averageScore === null ? (
              <span className="rating-new">NEW · not rated yet</span>
            ) : (
              <span>
                <StarIcon width={16} height={16} /> {anime.averageScore}
                <small> / 100</small>
              </span>
            )}
          </div>
          <BookmarkButton id={anime.id} title={title} className="detail-bookmark" />
        </div>
        <div className="detail-main">
          <h1>{title}</h1>
          {alt && <p className="detail-alt">{alt}</p>}
          <dl className="facts">
            <Fact label="Status" value={anime.statusLabel} />
            <Fact label="Type" value={anime.format} />
            <Fact label="Episodes" value={anime.episodes} />
            <Fact label="Season" value={anime.season} />
            <Fact label="Released" value={released(anime)} />
            <Fact label="Studio" value={anime.studio} />
            <Fact label="Duration" value={anime.duration} />
          </dl>
          {anime.genres.length > 0 && (
            <ul className="genre-chips" aria-label="Genres">
              {anime.genres.map((g) => (
                <li key={g}>
                  <Link to={`/browse?genre=${encodeURIComponent(g)}`}>{g}</Link>
                </li>
              ))}
            </ul>
          )}
          <p className="detail-source">
            <a href={anime.anilistUrl} target="_blank" rel="noreferrer">
              View on AniList
            </a>
          </p>
        </div>
      </div>

      <Section title={`Synopsis of ${title}`} tone="blue">
        {anime.synopsis ? <p className="synopsis">{anime.synopsis}</p> : <p className="state-empty">No synopsis is available yet.</p>}
      </Section>

      <Section title="Episodes" tone="purple">
        {anime.nextEpisode && <NextEpisode slot={anime.nextEpisode} />}
        {anime.timeline.length > 0 ? (
          <>
            <Timeline timeline={anime.timeline} />
            <p className="timeline-note">Times are in your local time. Only this year's episodes are listed.</p>
          </>
        ) : (
          <p className="state-empty">
            {anime.status === 'NOT_YET_RELEASED'
              ? 'The air dates have not been announced yet.'
              : 'No episode times are known for this show.'}
          </p>
        )}
      </Section>
    </article>
  )
}

export default function Detail() {
  const { id } = useParams()
  const numeric = id !== undefined && /^[1-9]\d{0,17}$/.test(id) ? Number(id) : null
  const query = useDetail(numeric)

  // An address like /anime/abc can never be valid: don't even ask the server.
  if (numeric === null) return <NotFound />
  // A 404 from the server means "no such show": say so plainly instead of a retry button.
  if (query.error && 'status' in query.error && query.error.status === 404) {
    return (
      <div className="state-box">
        <h1 className="page-title">Anime not found</h1>
        <p>We don't have a show with that address. It may have been removed.</p>
        <Link to="/browse" className="btn">Browse anime</Link>
      </div>
    )
  }
  return (
    <QueryBoundary
      isPending={query.isPending}
      error={query.error}
      isFetching={query.isFetching}
      onRetry={() => void query.refetch()}
      isEmpty={false}
      skeleton={<div className="skeleton detail-skeleton" />}
      emptyText=""
    >
      {query.data && <DetailView anime={query.data} />}
    </QueryBoundary>
  )
}
