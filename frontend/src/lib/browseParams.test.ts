import { describe, expect, it } from 'vitest'
import { defaultSort, pageWindow, readView, toApiParams, writeView } from './browseParams'

const read = (qs: string) => readView(new URLSearchParams(qs))

describe('readView', () => {
  it('uses sensible defaults for an empty address', () => {
    expect(read('')).toEqual({ q: '', scope: 'ALL', genre: '', format: '', letter: '', sort: 'POPULARITY', page: 0 })
  })

  it('ignores values it does not know instead of passing them on to the API', () => {
    const view = read('scope=NOPE&sort=SIDEWAYS&format=HOLOGRAM&letter=%25&page=banana')
    expect(view).toMatchObject({ scope: 'ALL', sort: 'POPULARITY', format: '', letter: '', page: 0 })
    expect(read('page=-4').page).toBe(0)
    expect(read('page=0').page).toBe(0)
  })

  it('reads real values, with pages counted from 1 in the address and from 0 inside', () => {
    expect(read('q=naruto&scope=AIRING&genre=Action&format=MOVIE&letter=k&sort=SCORE&page=3')).toEqual({
      q: 'naruto', scope: 'AIRING', genre: 'Action', format: 'MOVIE', letter: 'K', sort: 'SCORE', page: 2,
    })
  })

  it('picks each group its natural order, and A-Z order when a letter is chosen', () => {
    expect(read('scope=AIRING').sort).toBe('NEWEST')
    expect(read('scope=FINISHED').sort).toBe('RECENTLY_ENDED')
    expect(read('scope=UPCOMING').sort).toBe('SOONEST')
    expect(read('letter=B').sort).toBe('TITLE')
    expect(defaultSort('ALL', '')).toBe('POPULARITY')
  })

  it('trims and caps the search text', () => {
    expect(read('q=%20%20hi%20').q).toBe('hi')
    expect(read('q=' + 'x'.repeat(300)).q).toHaveLength(100)
  })
})

describe('writeView', () => {
  it('leaves out everything that is a default, so addresses stay short', () => {
    expect(writeView(read('')).toString()).toBe('')
    expect(writeView(read('scope=AIRING')).toString()).toBe('scope=AIRING') // NEWEST is the default for AIRING
  })

  it('round-trips a full view', () => {
    const qs = 'q=one+piece&scope=FINISHED&genre=Action&format=TV&letter=O&sort=SCORE&page=2'
    expect(read(writeView(read(qs)).toString())).toEqual(read(qs))
  })
})

describe('toApiParams', () => {
  it('turns empty strings into "not set" and always sends a page size', () => {
    expect(toApiParams(read('scope=UPCOMING'))).toEqual({
      q: undefined, scope: 'UPCOMING', genre: undefined, format: undefined, letter: undefined,
      sort: 'SOONEST', page: 0, size: 24,
    })
  })
})

describe('pageWindow', () => {
  it('shows every page when there are few', () => {
    expect(pageWindow(0, 1)).toEqual([0])
    expect(pageWindow(2, 5)).toEqual([0, 1, 2, 3, 4])
  })

  it('keeps first, last and a window around the current page, with gaps marked', () => {
    expect(pageWindow(10, 40)).toEqual([0, '…', 9, 10, 11, '…', 39])
    expect(pageWindow(0, 40)).toEqual([0, 1, 2, 3, '…', 39])
    expect(pageWindow(39, 40)).toEqual([0, '…', 36, 37, 38, 39])
  })
})
