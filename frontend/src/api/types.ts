// These types mirror the backend's JSON (the Java records in the `feed` package) one to one.
// A field that is `null` there is `| null` here, so TypeScript makes us handle "nothing to show".

export type AnimeStatus = 'RELEASING' | 'FINISHED' | 'NOT_YET_RELEASED' | 'HIATUS' | 'CANCELLED'

export interface AnimeCard {
  id: number
  titleRomaji: string
  titleEnglish: string | null
  coverImageUrl: string | null
  format: string | null
  season: string | null
  genres: string[]
  episodes: string | null // "Ep 4 / 12", "Ep 4 / ?", "12 episodes" or null
  averageScore: number | null // null = unrated, shown as a NEW badge
  startDate: string | null
  endDate: string | null
  status: AnimeStatus
}

export interface PageResponse<T> {
  items: T[]
  page: number // counts from 0
  size: number
  totalItems: number
  totalPages: number
}

export interface EpisodeEntry {
  anime: AnimeCard
  episode: number
  airingAt: string // ISO instant, UTC
}

export interface AnimeSpotlight {
  anime: AnimeCard
  bannerImageUrl: string | null
  synopsis: string | null
  studio: string | null
}

export interface EpisodeSlot {
  episode: number
  airingAt: string
  aired: boolean
}

export interface AnimeDetail {
  id: number
  titleRomaji: string
  titleEnglish: string | null
  coverImageUrl: string | null
  bannerImageUrl: string | null
  format: string | null
  status: AnimeStatus
  statusLabel: string
  season: string | null
  genres: string[]
  episodes: string | null
  averageScore: number | null
  startDate: string | null
  endDate: string | null
  studio: string | null
  duration: string | null
  synopsis: string | null
  anilistUrl: string
  nextEpisode: EpisodeSlot | null
  timeline: EpisodeSlot[]
}

export interface SiteMeta {
  lastSyncedAt: string | null
  animeCount: number
}

export type BrowseScope = 'ALL' | 'AIRING' | 'FINISHED' | 'UPCOMING'
export type BrowseSort = 'POPULARITY' | 'SCORE' | 'NEWEST' | 'SOONEST' | 'RECENTLY_ENDED' | 'TITLE'
