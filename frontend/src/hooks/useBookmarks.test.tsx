import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MAX_BOOKMARKS, parseIds, resetBookmarkCache, STORAGE_KEY, useBookmarks } from './useBookmarks'

beforeEach(() => {
  localStorage.clear()
  resetBookmarkCache()
})
afterEach(() => vi.restoreAllMocks())

describe('parseIds', () => {
  it('accepts a list of whole positive numbers and drops duplicates', () => {
    expect(parseIds('[3,1,3,2]')).toEqual([3, 1, 2])
  })

  it('ignores anything else instead of crashing', () => {
    expect(parseIds(null)).toEqual([])
    expect(parseIds('')).toEqual([])
    expect(parseIds('not json')).toEqual([])
    expect(parseIds('{"a":1}')).toEqual([])
    expect(parseIds('[1,"2",null,-4,2.5,0,7]')).toEqual([1, 7])
  })

  it('caps the list', () => {
    const many = JSON.stringify(Array.from({ length: MAX_BOOKMARKS + 50 }, (_, i) => i + 1))
    expect(parseIds(many)).toHaveLength(MAX_BOOKMARKS)
  })
})

describe('useBookmarks', () => {
  it('adds and removes a bookmark and saves it', () => {
    const { result } = renderHook(() => useBookmarks())
    expect(result.current.count).toBe(0)
    act(() => result.current.toggle(5))
    expect(result.current.has(5)).toBe(true)
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toEqual([5])
    act(() => result.current.toggle(9))
    expect(result.current.ids).toEqual([9, 5]) // newest first
    act(() => result.current.toggle(5))
    expect(result.current.ids).toEqual([9])
  })

  it('shows what an earlier visit saved', () => {
    localStorage.setItem(STORAGE_KEY, '[4,8]')
    const { result } = renderHook(() => useBookmarks())
    expect(result.current.ids).toEqual([4, 8])
  })

  it('survives corrupted storage', () => {
    localStorage.setItem(STORAGE_KEY, '{{{')
    const { result } = renderHook(() => useBookmarks())
    expect(result.current.ids).toEqual([])
    act(() => result.current.toggle(1))
    expect(result.current.ids).toEqual([1])
  })

  it('keeps working in memory when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError')
    })
    const { result } = renderHook(() => useBookmarks())
    act(() => result.current.toggle(12))
    expect(result.current.has(12)).toBe(true)
  })

  it('updates when another tab changes the list', () => {
    const { result } = renderHook(() => useBookmarks())
    act(() => {
      localStorage.setItem(STORAGE_KEY, '[77]')
      window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY }))
    })
    expect(result.current.ids).toEqual([77])
  })

  it('stops adding at the limit', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from({ length: MAX_BOOKMARKS }, (_, i) => i + 1)))
    const { result } = renderHook(() => useBookmarks())
    act(() => result.current.toggle(9999))
    expect(result.current.has(9999)).toBe(false)
    act(() => result.current.toggle(1)) // removing still works
    expect(result.current.has(1)).toBe(false)
  })
})
