import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { apiGet, type Params } from './client'
import type {
  AnimeCard,
  AnimeSpotlight,
  BrowseScope,
  BrowseSort,
  EpisodeEntry,
  PageResponse,
  SiteMeta,
} from './types'

export interface BrowseParams {
  q?: string
  scope?: BrowseScope
  genre?: string
  format?: string
  letter?: string
  sort?: BrowseSort
  page?: number
  size?: number
}

/** Query keys in one place, so a typo can't make two screens cache the same data twice. */
export const keys = {
  meta: ['meta'] as const,
  genres: ['genres'] as const,
  trending: (limit: number) => ['trending', limit] as const,
  latest: (limit: number) => ['latest', limit] as const,
  browse: (params: BrowseParams) => ['browse', params] as const,
}

export const fetchMeta = (signal?: AbortSignal) => apiGet<SiteMeta>('/api/meta', undefined, { signal })
export const fetchGenres = (signal?: AbortSignal) => apiGet<string[]>('/api/genres', undefined, { signal })
export const fetchTrending = (limit: number, signal?: AbortSignal) =>
  apiGet<AnimeSpotlight[]>('/api/anime/trending', { limit }, { signal })
export const fetchLatest = (limit: number, signal?: AbortSignal) =>
  apiGet<EpisodeEntry[]>('/api/episodes/latest', { limit }, { signal })
export const fetchBrowse = (params: BrowseParams, signal?: AbortSignal) =>
  apiGet<PageResponse<AnimeCard>>('/api/anime/browse', params as Params, { signal })

export function useBrowse(params: BrowseParams) {
  return useQuery({
    queryKey: keys.browse(params),
    queryFn: ({ signal }) => fetchBrowse(params, signal),
    placeholderData: keepPreviousData, // while page 2 loads, keep showing page 1 instead of flashing empty
  })
}

export const useGenres = () =>
  useQuery({ queryKey: keys.genres, queryFn: ({ signal }) => fetchGenres(signal), staleTime: 60 * 60_000 })

export const useTrending = (limit: number) =>
  useQuery({ queryKey: keys.trending(limit), queryFn: ({ signal }) => fetchTrending(limit, signal) })

export const useLatest = (limit: number) =>
  useQuery({ queryKey: keys.latest(limit), queryFn: ({ signal }) => fetchLatest(limit, signal) })
