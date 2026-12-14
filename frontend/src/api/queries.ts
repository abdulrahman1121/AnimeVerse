import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { apiGet, type Params } from './client'
import type {
  AnimeCard,
  AnimeDetail,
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
  detail: (id: number) => ['detail', id] as const,
  schedule: (from: string, to: string) => ['schedule', from, to] as const,
  bookmarks: (ids: number[]) => ['bookmarks', ids.join(',')] as const,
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

export const fetchDetail = (id: number, signal?: AbortSignal) =>
  apiGet<AnimeDetail>(`/api/anime/${id}`, undefined, { signal })

export const useDetail = (id: number | null) =>
  useQuery({
    queryKey: keys.detail(id ?? -1),
    queryFn: ({ signal }) => fetchDetail(id as number, signal),
    enabled: id !== null,
  })

export const fetchSchedule = (from: string, to: string, signal?: AbortSignal) =>
  apiGet<EpisodeEntry[]>('/api/schedule', { from, to }, { signal })

export const useSchedule = (from: string, to: string) =>
  useQuery({ queryKey: keys.schedule(from, to), queryFn: ({ signal }) => fetchSchedule(from, to, signal) })

const BY_IDS_CHUNK = 50 // the server accepts at most 50 ids per request

/** Cards for saved ids, in the saved order. Splits into chunks of 50 so any number of bookmarks works. */
export async function fetchCardsByIds(ids: number[], signal?: AbortSignal): Promise<AnimeCard[]> {
  const chunks: number[][] = []
  for (let i = 0; i < ids.length; i += BY_IDS_CHUNK) chunks.push(ids.slice(i, i + BY_IDS_CHUNK))
  const parts = await Promise.all(
    chunks.map((chunk) => apiGet<AnimeCard[]>('/api/anime/by-ids', { ids: chunk.join(',') }, { signal })),
  )
  return parts.flat()
}

export const useBookmarkedCards = (ids: number[]) =>
  useQuery({
    queryKey: keys.bookmarks(ids),
    queryFn: ({ signal }) => fetchCardsByIds(ids, signal),
    enabled: ids.length > 0,
    placeholderData: keepPreviousData,
  })
