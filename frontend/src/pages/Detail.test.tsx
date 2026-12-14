import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetBookmarkCache } from '../hooks/useBookmarks'
import { makeDetail } from '../test/fixtures'
import { jsonResponse, mockApi, renderWithProviders } from '../test/render'
import Detail from './Detail'

beforeEach(() => {
  localStorage.clear()
  resetBookmarkCache()
})
afterEach(() => vi.unstubAllGlobals())

const ui = (
  <Routes>
    <Route path="/anime/:id" element={<Detail />} />
  </Routes>
)

describe('Detail', () => {
  it('shows everything the card promises plus synopsis, studio and episode times', async () => {
    mockApi({ '/api/anime/1': () => jsonResponse(makeDetail()) })
    renderWithProviders(ui, { route: '/anime/1' })
    expect(await screen.findByRole('heading', { level: 1, name: 'Gel Piyo' })).toBeInTheDocument()
    expect(screen.getByText('Gelpiyo')).toBeInTheDocument() // the other title
    expect(screen.getByText('Studio X')).toBeInTheDocument()
    expect(screen.getByText('Airing')).toBeInTheDocument()
    expect(screen.getByText('Fall 2026')).toBeInTheDocument()
    expect(screen.getByText('74')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Comedy' })).toHaveAttribute('href', '/browse?genre=Comedy')
    expect(screen.getByText(/A chick learns to fly/)).toBeInTheDocument()
    expect(screen.getByText(/Episode 5/, { selector: 'strong' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View on AniList' })).toHaveAttribute('href', 'https://anilist.co/anime/1')
    expect(document.title).toBe('Gel Piyo · AnimeVerse')
    // newest episode first
    const items = screen.getAllByRole('listitem').filter((li) => li.className.includes('is-'))
    expect(items[0]).toHaveTextContent('Episode 5')
  })

  it('says NEW, not a made-up score, and copes with every optional part missing', async () => {
    mockApi({
      '/api/anime/2': () =>
        jsonResponse(
          makeDetail({
            id: 2, averageScore: null, studio: null, duration: null, synopsis: null, genres: [], titleEnglish: null,
            nextEpisode: null, timeline: [], status: 'NOT_YET_RELEASED', statusLabel: 'Not yet released',
          }),
        ),
    })
    renderWithProviders(ui, { route: '/anime/2' })
    expect(await screen.findByRole('heading', { level: 1, name: 'Gelpiyo' })).toBeInTheDocument()
    expect(screen.getByText(/NEW · not rated yet/)).toBeInTheDocument()
    expect(screen.getByText('No synopsis is available yet.')).toBeInTheDocument()
    expect(screen.getByText('The air dates have not been announced yet.')).toBeInTheDocument()
    expect(screen.queryByText('Studio')).not.toBeInTheDocument()
  })

  it('can bookmark from the detail page', async () => {
    mockApi({ '/api/anime/1': () => jsonResponse(makeDetail()) })
    renderWithProviders(ui, { route: '/anime/1' })
    await userEvent.click(await screen.findByRole('button', { name: 'Bookmark Gel Piyo' }))
    expect(JSON.parse(localStorage.getItem('animeverse.bookmarks.v1')!)).toEqual([1])
  })

  it('says "not found" for an unknown show, without a retry button', async () => {
    mockApi({ '/api/anime/999': () => jsonResponse({ detail: 'No anime with id 999' }, 404) })
    renderWithProviders(ui, { route: '/anime/999' })
    expect(await screen.findByRole('heading', { name: 'Anime not found' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
  })

  it('does not even ask the server for an address that cannot be an id', () => {
    const fetchMock = mockApi({})
    renderWithProviders(ui, { route: '/anime/abc' })
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('shows an outage with Try again, and recovers', async () => {
    let up = false
    mockApi({ '/api/anime/1': () => (up ? jsonResponse(makeDetail()) : jsonResponse({ detail: 'The data is temporarily unavailable.' }, 503)) })
    renderWithProviders(ui, { route: '/anime/1' })
    expect(await screen.findByRole('alert')).toHaveTextContent('temporarily unavailable')
    up = true
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Gel Piyo' })).toBeInTheDocument()
  })
})
