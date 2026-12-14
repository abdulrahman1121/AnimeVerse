import type { BrowseParams } from '../api/queries'
import type { BrowseScope, BrowseSort } from '../api/types'

export const PAGE_SIZE = 24

export const SCOPES: BrowseScope[] = ['ALL', 'AIRING', 'FINISHED', 'UPCOMING']
export const SORTS: BrowseSort[] = ['POPULARITY', 'SCORE', 'NEWEST', 'SOONEST', 'RECENTLY_ENDED', 'TITLE']
export const FORMATS = ['TV', 'MOVIE', 'OVA', 'ONA', 'SPECIAL', 'TV_SHORT'] as const

/** What the visitor chose, read from the address. Every value is checked, so a hand-edited URL can't cause a 400. */
export interface BrowseView {
  q: string
  scope: BrowseScope
  genre: string
  format: string
  letter: string
  sort: BrowseSort
  page: number // 0-based, like the API
}

/** The sort a group looks best in when the visitor hasn't picked one (the V1 order for each group). */
export function defaultSort(scope: BrowseScope, letter: string): BrowseSort {
  if (letter) return 'TITLE'
  if (scope === 'AIRING') return 'NEWEST'
  if (scope === 'FINISHED') return 'RECENTLY_ENDED'
  if (scope === 'UPCOMING') return 'SOONEST'
  return 'POPULARITY'
}

export function readView(search: URLSearchParams): BrowseView {
  const scopeRaw = search.get('scope') ?? ''
  const scope = (SCOPES as string[]).includes(scopeRaw) ? (scopeRaw as BrowseScope) : 'ALL'
  const formatRaw = search.get('format') ?? ''
  const letterRaw = (search.get('letter') ?? '').toUpperCase()
  const letter = /^([A-Z]|#)$/.test(letterRaw) ? letterRaw : ''
  const sortRaw = search.get('sort') ?? ''
  const sort = (SORTS as string[]).includes(sortRaw) ? (sortRaw as BrowseSort) : defaultSort(scope, letter)
  const pageRaw = Number.parseInt(search.get('page') ?? '1', 10)
  return {
    q: (search.get('q') ?? '').trim().slice(0, 100),
    scope,
    genre: search.get('genre') ?? '',
    format: (FORMATS as readonly string[]).includes(formatRaw) ? formatRaw : '',
    letter,
    sort,
    page: Number.isFinite(pageRaw) && pageRaw > 1 ? pageRaw - 1 : 0,
  }
}

/** The inverse: only values that differ from the defaults go into the address, so URLs stay short. */
export function writeView(view: BrowseView): URLSearchParams {
  const out = new URLSearchParams()
  if (view.q) out.set('q', view.q)
  if (view.scope !== 'ALL') out.set('scope', view.scope)
  if (view.genre) out.set('genre', view.genre)
  if (view.format) out.set('format', view.format)
  if (view.letter) out.set('letter', view.letter)
  if (view.sort !== defaultSort(view.scope, view.letter)) out.set('sort', view.sort)
  if (view.page > 0) out.set('page', String(view.page + 1)) // people count pages from 1
  return out
}

export function toApiParams(view: BrowseView): BrowseParams {
  return {
    q: view.q || undefined,
    scope: view.scope,
    genre: view.genre || undefined,
    format: view.format || undefined,
    letter: view.letter || undefined,
    sort: view.sort,
    page: view.page,
    size: PAGE_SIZE,
  }
}

/** Which page numbers to show in the pager: always the first and last, and a window around the current one. */
export function pageWindow(current: number, total: number): (number | '…')[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i)
  const pages = new Set([0, total - 1, current - 1, current, current + 1])
  if (current <= 2) [1, 2, 3].forEach((p) => pages.add(p))
  if (current >= total - 3) [total - 2, total - 3, total - 4].forEach((p) => pages.add(p))
  const sorted = [...pages].filter((p) => p >= 0 && p < total).sort((a, b) => a - b)
  const out: (number | '…')[] = []
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) out.push('…')
    out.push(p)
  })
  return out
}
