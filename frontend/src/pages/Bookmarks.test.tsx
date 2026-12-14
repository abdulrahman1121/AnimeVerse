import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetBookmarkCache } from '../hooks/useBookmarks'
import { makeCard } from '../test/fixtures'
import { jsonResponse, mockApi, renderWithProviders } from '../test/render'
import Bookmarks from './Bookmarks'

beforeEach(() => {
  localStorage.clear()
  resetBookmarkCache()
})
afterEach(() => vi.unstubAllGlobals())

const save = (ids: number[]) => {
  localStorage.setItem('animeverse.bookmarks.v1', JSON.stringify(ids))
  resetBookmarkCache()
}

describe('Bookmarks', () => {
  it('explains the empty state and makes no request at all', () => {
    const fetchMock = mockApi({})
    renderWithProviders(<Bookmarks />)
    expect(screen.getByText(/haven't bookmarked anything yet/)).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('shows saved shows in the saved order with one request', async () => {
    save([2, 1])
    const fetchMock = mockApi({
      '/api/anime/by-ids?ids=2%2C1': () =>
        jsonResponse([makeCard({ id: 2, titleEnglish: 'Second Saved' }), makeCard({ id: 1, titleEnglish: 'First Saved' })]),
    })
    renderWithProviders(<Bookmarks />)
    const titles = await screen.findAllByRole('heading', { level: 3 })
    expect(titles.map((t) => t.textContent)).toEqual(['Second Saved', 'First Saved'])
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('splits more than 50 bookmarks into several requests', async () => {
    save(Array.from({ length: 120 }, (_, i) => i + 1))
    const urls: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        urls.push(String(input))
        return jsonResponse([])
      }),
    )
    renderWithProviders(<Bookmarks />)
    await vi.waitFor(() => expect(urls.length).toBe(3))
    const sizes = urls.map((u) => decodeURIComponent(new URL(u, 'http://x').searchParams.get('ids')!).split(',').length)
    expect(sizes).toEqual([50, 50, 20])
  })

  it('removing a bookmark takes the card away at once', async () => {
    save([1])
    mockApi({ '/api/anime/by-ids': () => jsonResponse([makeCard({ id: 1, titleEnglish: 'Going Away' })]) })
    renderWithProviders(<Bookmarks />)
    await userEvent.click(await screen.findByRole('button', { name: 'Remove Going Away from bookmarks' }))
    expect(screen.queryByText('Going Away')).not.toBeInTheDocument()
    expect(screen.getByText(/haven't bookmarked anything yet/)).toBeInTheDocument()
  })

  it('offers to clean up bookmarks whose show no longer exists', async () => {
    save([1, 404])
    mockApi({ '/api/anime/by-ids': () => jsonResponse([makeCard({ id: 1, titleEnglish: 'Still Here' })]) })
    renderWithProviders(<Bookmarks />)
    expect(await screen.findByText('Still Here')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('1 bookmarked show is no longer available.')
    await userEvent.click(screen.getByRole('button', { name: 'Remove it' }))
    expect(JSON.parse(localStorage.getItem('animeverse.bookmarks.v1')!)).toEqual([1])
  })

  it('shows an error with Try again when the API is down, and keeps the bookmarks', async () => {
    save([1])
    let up = false
    mockApi({
      '/api/anime/by-ids': () =>
        up ? jsonResponse([makeCard({ id: 1, titleEnglish: 'Recovered' })]) : jsonResponse({ detail: 'The data is temporarily unavailable.' }, 503),
    })
    renderWithProviders(<Bookmarks />)
    expect(await screen.findByRole('alert')).toHaveTextContent('temporarily unavailable')
    expect(JSON.parse(localStorage.getItem('animeverse.bookmarks.v1')!)).toEqual([1])
    up = true
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Recovered')).toBeInTheDocument()
  })
})
