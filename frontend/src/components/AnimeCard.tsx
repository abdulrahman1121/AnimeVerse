import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { AnimeCard as AnimeCardData } from '../api/types'
import { displayTitle, progressChip, STATUS_LABEL } from '../lib/anime'
import { BookmarkButton } from './BookmarkButton'
import { StarIcon } from './Icons'
import { Poster } from './Poster'
import './cards.css'

interface Props {
  anime: AnimeCardData
  /** Replaces the episode chip, e.g. "Ep 11" for an episode that just aired. */
  chip?: string | null
  /** Replaces the genre line, e.g. "20 hours ago". */
  note?: ReactNode
}

/**
 * One poster card. It always shows the things V1 promises: the score (or a NEW badge for an
 * unrated show), the episode progress, the broadcast season and the genres.
 */
export function AnimeCard({ anime, chip, note }: Props) {
  const title = displayTitle(anime)
  const chipText = chip === undefined ? progressChip(anime.episodes, anime.startDate) : chip
  const genres = anime.genres.slice(0, 3).join(', ')
  return (
    <article className="anime-card">
      <Link to={`/anime/${anime.id}`} className="anime-card-link" aria-label={title}>
        <div className="poster-wrap">
          <Poster src={anime.coverImageUrl} title={title} />
          {anime.averageScore === null ? (
            <span className="chip chip-new" title="Not rated yet">
              NEW
            </span>
          ) : (
            <span className="chip chip-score" title="AniList average score">
              <StarIcon width={11} height={11} /> {anime.averageScore}
            </span>
          )}
          {chipText && <span className="chip chip-episodes">{chipText}</span>}
          {anime.format && <span className="chip chip-format">{anime.format}</span>}
        </div>
        <h3 className="anime-card-title">{title}</h3>
        <p className="anime-card-meta">
          <span className={`status-dot status-${anime.status.toLowerCase()}`} aria-hidden="true" />
          <span className="visually-hidden">{STATUS_LABEL[anime.status]}. </span>
          {anime.season ?? STATUS_LABEL[anime.status]}
        </p>
        <p className="anime-card-genres">{note ?? (genres || ' ')}</p>
      </Link>
      <BookmarkButton id={anime.id} title={title} className="anime-card-bookmark" />
    </article>
  )
}
