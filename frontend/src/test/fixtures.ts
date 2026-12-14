import type { AnimeCard, AnimeDetail, AnimeSpotlight, EpisodeEntry, PageResponse } from '../api/types'

export function makeCard(overrides: Partial<AnimeCard> = {}): AnimeCard {
  return {
    id: 1,
    titleRomaji: 'Gelpiyo',
    titleEnglish: 'Gel Piyo',
    coverImageUrl: 'https://img.test/1.jpg',
    format: 'TV',
    season: 'Fall 2026',
    genres: ['Comedy', 'Slice of Life'],
    episodes: 'Ep 4 / 12',
    averageScore: 74,
    startDate: 'Oct 4, 2026',
    endDate: null,
    status: 'RELEASING',
    ...overrides,
  }
}

export function makePage(items: AnimeCard[], overrides: Partial<PageResponse<AnimeCard>> = {}): PageResponse<AnimeCard> {
  return { items, page: 0, size: items.length || 10, totalItems: items.length, totalPages: 1, ...overrides }
}

export const makeSpotlight = (overrides: Partial<AnimeSpotlight> = {}): AnimeSpotlight => ({
  anime: makeCard(),
  bannerImageUrl: null,
  synopsis: 'A short synopsis.',
  studio: 'Studio X',
  ...overrides,
})

export const makeEntry = (overrides: Partial<EpisodeEntry> = {}): EpisodeEntry => ({
  anime: makeCard(),
  episode: 5,
  airingAt: new Date(Date.now() - 3 * 3600_000).toISOString(),
  ...overrides,
})

export const makeDetail = (overrides: Partial<AnimeDetail> = {}): AnimeDetail => ({
  id: 1,
  titleRomaji: 'Gelpiyo',
  titleEnglish: 'Gel Piyo',
  coverImageUrl: 'https://img.test/1.jpg',
  bannerImageUrl: null,
  format: 'TV',
  status: 'RELEASING',
  statusLabel: 'Airing',
  season: 'Fall 2026',
  genres: ['Comedy', 'Slice of Life'],
  episodes: 'Ep 4 / 12',
  averageScore: 74,
  startDate: 'Oct 4, 2026',
  endDate: null,
  studio: 'Studio X',
  duration: '24 min per ep',
  synopsis: 'A chick learns to fly.\nBadly.',
  anilistUrl: 'https://anilist.co/anime/1',
  nextEpisode: { episode: 5, airingAt: new Date(Date.now() + 2 * 86_400_000).toISOString(), aired: false },
  timeline: [
    { episode: 4, airingAt: new Date(Date.now() - 5 * 86_400_000).toISOString(), aired: true },
    { episode: 5, airingAt: new Date(Date.now() + 2 * 86_400_000).toISOString(), aired: false },
  ],
  ...overrides,
})
