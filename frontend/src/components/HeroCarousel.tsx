import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useTrending } from '../api/queries'
import type { AnimeSpotlight } from '../api/types'
import { displayTitle, STATUS_LABEL } from '../lib/anime'
import { ChevronLeft, ChevronRight } from './Icons'
import { Poster } from './Poster'
import { QueryBoundary } from './QueryBoundary'
import './hero.css'

const SLIDE_MS = 7000

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** The featured slides on top of the home page: the most popular airing shows. */
export function HeroCarousel() {
  const query = useTrending(6)
  return (
    <QueryBoundary
      isPending={query.isPending}
      error={query.error}
      isFetching={query.isFetching}
      onRetry={() => void query.refetch()}
      isEmpty={query.data?.length === 0}
      skeleton={<div className="hero skeleton hero-skeleton" />}
      emptyText="Nothing is featured right now."
    >
      {query.data && <Slides slides={query.data} />}
    </QueryBoundary>
  )
}

export function Slides({ slides }: { slides: AnimeSpotlight[] }) {
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const count = slides.length
  const current = slides[Math.min(index, count - 1)]

  // Auto-advance, unless the visitor is interacting or has asked their system for less motion.
  useEffect(() => {
    if (paused || count < 2 || prefersReducedMotion()) return
    const timer = window.setInterval(() => setIndex((i) => (i + 1) % count), SLIDE_MS)
    return () => window.clearInterval(timer)
  }, [paused, count])

  const go = (next: number) => setIndex((next + count) % count)
  const { anime } = current
  const title = displayTitle(anime)
  const backdrop = current.bannerImageUrl ?? anime.coverImageUrl

  return (
    <div
      className="hero"
      role="group"
      aria-roledescription="carousel"
      aria-label="Featured anime"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      {backdrop && <div className="hero-backdrop" style={{ backgroundImage: `url("${backdrop}")` }} aria-hidden="true" />}
      <div className="hero-slide" aria-live={paused ? 'polite' : 'off'}>
        <Link to={`/anime/${anime.id}`} className="hero-poster" tabIndex={-1} aria-hidden="true">
          <Poster src={anime.coverImageUrl} title={title} eager />
        </Link>
        <div className="hero-info">
          <h2 className="hero-title">
            <Link to={`/anime/${anime.id}`}>{title}</Link>
          </h2>
          <p className="hero-sub">{[anime.season, anime.format].filter(Boolean).join(' · ')}</p>
          {anime.genres.length > 0 && <p className="hero-genres">{anime.genres.join(', ')}</p>}
          {current.synopsis && (
            <>
              <h3 className="hero-label">Summary</h3>
              <p className="hero-synopsis">{current.synopsis}</p>
            </>
          )}
          <p className="hero-facts">
            <span>Status: {STATUS_LABEL[anime.status]}</span>
            {anime.episodes && <span>{anime.episodes}</span>}
            {current.studio && <span>{current.studio}</span>}
            {anime.averageScore !== null && <span>★ {anime.averageScore}</span>}
          </p>
          <Link to={`/anime/${anime.id}`} className="btn hero-cta">
            View details
          </Link>
        </div>
      </div>
      {count > 1 && (
        <>
          <button type="button" className="hero-arrow hero-prev" aria-label="Previous slide" onClick={() => go(index - 1)}>
            <ChevronLeft />
          </button>
          <button type="button" className="hero-arrow hero-next" aria-label="Next slide" onClick={() => go(index + 1)}>
            <ChevronRight />
          </button>
          <div className="hero-dots">
            {slides.map((s, i) => (
              <button
                type="button"
                key={s.anime.id}
                className={i === index ? 'is-active' : ''}
                aria-label={`Show slide ${i + 1}: ${displayTitle(s.anime)}`}
                aria-current={i === index}
                onClick={() => setIndex(i)}
              />
            ))}
          </div>
        </>
      )}
    </div>
  )
}
