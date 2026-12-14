import { useLatest } from '../api/queries'
import { BrowseGrid, CardSkeletons } from '../components/CardGrid'
import { AnimeCard } from '../components/AnimeCard'
import { HeroCarousel } from '../components/HeroCarousel'
import { QueryBoundary } from '../components/QueryBoundary'
import { QuickFilter } from '../components/QuickFilter'
import { Section } from '../components/Section'
import { TopAnime } from '../components/TopAnime'
import { episodeChip } from '../lib/anime'
import { relativeTime } from '../lib/time'

function LatestEpisodes() {
  const query = useLatest(10)
  return (
    <QueryBoundary
      isPending={query.isPending}
      error={query.error}
      isFetching={query.isFetching}
      onRetry={() => void query.refetch()}
      isEmpty={query.data?.length === 0}
      skeleton={<CardSkeletons />}
      emptyText="No episodes have aired in the last week."
    >
      <div className="card-grid">
        {query.data?.map((entry) => (
          <AnimeCard
            key={`${entry.anime.id}-${entry.episode}`}
            anime={entry.anime}
            chip={episodeChip(entry.episode)}
            note={relativeTime(entry.airingAt)}
          />
        ))}
      </div>
    </QueryBoundary>
  )
}

/**
 * The home page. Each block loads on its own, so one slow or failing request leaves the rest of
 * the page working. The three groups follow the V1 order: airing now, finished this year, upcoming.
 */
export default function Home() {
  return (
    <div className="page-grid">
      <div>
        <HeroCarousel />
        <Section title="Latest episodes" tone="purple" viewAll="/schedule">
          <LatestEpisodes />
        </Section>
        <Section title="Airing now" tone="blue" viewAll="/browse?scope=AIRING&sort=NEWEST">
          <BrowseGrid params={{ scope: 'AIRING', sort: 'NEWEST', size: 10 }} emptyText="Nothing is airing right now." />
        </Section>
        <Section title="Finished this year" tone="purple" viewAll="/browse?scope=FINISHED&sort=RECENTLY_ENDED">
          <BrowseGrid
            params={{ scope: 'FINISHED', sort: 'RECENTLY_ENDED', size: 10 }}
            emptyText="No show has finished yet this year."
          />
        </Section>
        <Section title="Upcoming" tone="orange" viewAll="/browse?scope=UPCOMING&sort=SOONEST">
          <BrowseGrid
            params={{ scope: 'UPCOMING', sort: 'SOONEST', size: 10 }}
            emptyText="Nothing new has been announced for the coming months."
          />
        </Section>
      </div>
      <aside aria-label="Filters and rankings">
        <QuickFilter />
        <TopAnime />
      </aside>
    </div>
  )
}
