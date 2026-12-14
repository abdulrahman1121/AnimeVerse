import { useCallback, useSyncExternalStore } from 'react'

/**
 * Bookmarks live in the visitor's own browser (localStorage): V1 has no accounts.
 *
 * Things that can go wrong, and what happens:
 *  - localStorage is blocked (private mode, a strict setting): reads and writes throw, so we keep
 *    the list in memory for this tab instead. Bookmarks work until the tab closes.
 *  - the stored text was edited or corrupted: anything that isn't a list of whole positive numbers
 *    is ignored, and a bad entry never crashes the page.
 *  - two tabs open: the "storage" event keeps them in step.
 *  - a runaway list: capped at MAX so storage can't be filled.
 */
export const STORAGE_KEY = 'animeverse.bookmarks.v1'
export const MAX_BOOKMARKS = 200

const listeners = new Set<() => void>()
let memoryFallback: string | null = null
let cache: { raw: string | null; ids: number[] } = { raw: null, ids: [] }

function readRaw(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? memoryFallback
  } catch {
    return memoryFallback
  }
}

export function parseIds(raw: string | null): number[] {
  if (!raw) return []
  try {
    const value: unknown = JSON.parse(raw)
    if (!Array.isArray(value)) return []
    const ids = value.filter((v): v is number => Number.isInteger(v) && v > 0)
    return [...new Set(ids)].slice(0, MAX_BOOKMARKS)
  } catch {
    return []
  }
}

// useSyncExternalStore needs getSnapshot to return the SAME array until the data changes,
// otherwise React would re-render forever. So the parsed list is cached by its raw text.
function getSnapshot(): number[] {
  const raw = readRaw()
  if (raw !== cache.raw) cache = { raw, ids: parseIds(raw) }
  return cache.ids
}

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange)
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) onChange()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(onChange)
    window.removeEventListener('storage', onStorage)
  }
}

function write(ids: number[]) {
  const raw = JSON.stringify(ids)
  try {
    localStorage.setItem(STORAGE_KEY, raw)
    memoryFallback = null
  } catch {
    memoryFallback = raw
  }
  listeners.forEach((listener) => listener())
}

/** For tests: forget everything held in memory. */
export function resetBookmarkCache() {
  memoryFallback = null
  cache = { raw: null, ids: [] }
}

export function useBookmarks() {
  const ids = useSyncExternalStore(subscribe, getSnapshot, () => [])
  const toggle = useCallback((id: number) => {
    const current = getSnapshot()
    if (current.includes(id)) {
      write(current.filter((x) => x !== id))
    } else if (current.length < MAX_BOOKMARKS) {
      write([id, ...current]) // newest first
    }
  }, [])
  const has = useCallback((id: number) => ids.includes(id), [ids])
  return { ids, has, toggle, count: ids.length }
}
