import { apiGet } from './client'
import type { SiteMeta } from './types'

/** Query keys in one place, so a typo can't make two screens cache the same data twice. */
export const keys = {
  meta: ['meta'] as const,
}

export const fetchMeta = (signal?: AbortSignal) => apiGet<SiteMeta>('/api/meta', undefined, { signal })
