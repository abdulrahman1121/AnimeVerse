import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { resetBookmarkCache } from './hooks/useBookmarks'
import { makeDetail } from './test/fixtures'
import { jsonResponse, mockApi, renderWithProviders } from './test/render'

beforeEach(() => {
  localStorage.clear()
  resetBookmarkCache()
})
afterEach(() => vi.unstubAllGlobals())

const meta = (extra = {}) => ({ lastSyncedAt: new Date(Date.now() - 2 * 3600_000).toISOString(), animeCount: 890, ...extra })

describe('App shell', () => {
  it('shows the data freshness in the footer once the API answers', async () => {
    mockApi({ '/api/meta': () => jsonResponse(meta()) })
    renderWithProviders(<App />, { route: '/bookmarks' })
    expect(await screen.findByText(/890 shows · updated 2 hours ago/)).toBeInTheDocument()
  })

  it('explains an outage in the footer and lets the visitor try again', async () => {
    let up = false
    mockApi({
      '/api/meta': () =>
        up
          ? jsonResponse(meta({ lastSyncedAt: null, animeCount: 3 }))
          : jsonResponse({ title: 'Temporarily unavailable', detail: 'The data is temporarily unavailable. Please try again in a moment.' }, 503),
    })
    renderWithProviders(<App />, { route: '/bookmarks' })
    expect(await screen.findByRole('alert')).toHaveTextContent('temporarily unavailable')
    up = true
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText(/3 shows · waiting for the first update/)).toBeInTheDocument()
  })

  it('has the main navigation and a skip link', () => {
    mockApi({ '/api/meta': () => jsonResponse(meta()) })
    renderWithProviders(<App />, { route: '/bookmarks' })
    const nav = screen.getByRole('navigation', { name: 'Main' })
    for (const name of ['Home', 'Browse A–Z', 'Schedule', 'Bookmarks']) {
      expect(nav).toHaveTextContent(name)
    }
    expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveAttribute('href', '#main')
  })

  it('searches: submitting text goes to the browse page, an empty box does nothing', async () => {
    mockApi({
      '/api/meta': () => jsonResponse(meta()),
      '/api/genres': () => jsonResponse([]),
      '/api/anime/browse': () => jsonResponse({ items: [], page: 0, size: 24, totalItems: 0, totalPages: 0 }),
    })
    renderWithProviders(<App />, { route: '/bookmarks' })
    const box = screen.getByRole('searchbox', { name: 'Search anime' })
    await userEvent.type(box, '   {enter}')
    expect(screen.getByRole('heading', { name: 'Bookmarks' })).toBeInTheDocument() // still here
    await userEvent.type(box, 'one piece{enter}')
    expect(await screen.findByRole('heading', { name: /Search results for/ })).toHaveTextContent('one piece')
  })

  it('opens a random show from "Surprise me!"', async () => {
    mockApi({
      '/api/meta': () => jsonResponse(meta()),
      '/api/anime/random': () => jsonResponse({ id: 42 }),
      '/api/anime/42': () => jsonResponse(makeDetail({ id: 42, titleEnglish: 'Random Pick' })),
    })
    renderWithProviders(<App />, { route: '/bookmarks' })
    await userEvent.click(screen.getByRole('button', { name: /Surprise me/ }))
    expect(await screen.findByRole('heading', { name: 'Random Pick', level: 1 })).toBeInTheDocument()
  })

  it('says so, and stays put, when "Surprise me!" fails', async () => {
    mockApi({
      '/api/meta': () => jsonResponse(meta()),
      '/api/anime/random': () => jsonResponse({ detail: 'There is nothing to pick from yet.' }, 404),
    })
    renderWithProviders(<App />, { route: '/bookmarks' })
    await userEvent.click(screen.getByRole('button', { name: /Surprise me/ }))
    expect(await screen.findByText('There is nothing to pick from yet.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Bookmarks' })).toBeInTheDocument()
  })

  it('shows a not-found page with a way home for an unknown address', () => {
    mockApi({ '/api/meta': () => jsonResponse(meta()) })
    renderWithProviders(<App />, { route: '/nope' })
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to the home page' })).toHaveAttribute('href', '/')
  })

  it('counts bookmarks in the navigation', () => {
    localStorage.setItem('animeverse.bookmarks.v1', '[1,2,3]')
    mockApi({ '/api/meta': () => jsonResponse(meta()) })
    renderWithProviders(<App />, { route: '/bookmarks' })
    expect(screen.getByRole('link', { name: 'Bookmarks (3)' })).toBeInTheDocument()
  })
})
