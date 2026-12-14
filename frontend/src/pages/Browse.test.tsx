import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetBookmarkCache } from '../hooks/useBookmarks'
import { makeCard, makePage } from '../test/fixtures'
import { jsonResponse, renderWithProviders } from '../test/render'
import Browse from './Browse'

beforeEach(() => {
  localStorage.clear()
  resetBookmarkCache()
})
afterEach(() => vi.unstubAllGlobals())

function Where() {
  const { search } = useLocation()
  return <p data-testid="search">{search}</p>
}
const ui = (
  <>
    <Routes>
      <Route path="/browse" element={<Browse />} />
    </Routes>
    <Where />
  </>
)

/** Records every browse URL and answers with `answer(url)`. */
function mockBrowse(answer: (url: URL) => Response) {
  const urls: URL[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), 'http://x')
      if (url.pathname === '/api/genres') return jsonResponse(['Action', 'Comedy'])
      if (url.pathname === '/api/anime/browse') {
        urls.push(url)
        return answer(url)
      }
      throw new Error(`Unexpected request in test: ${url}`)
    }),
  )
  return urls
}
const one = (title = 'Found Show') => jsonResponse(makePage([makeCard({ titleEnglish: title })], { totalItems: 1 }))

describe('Browse', () => {
  it('asks the API for exactly what the address says', async () => {
    const urls = mockBrowse(() => one())
    renderWithProviders(ui, { route: '/browse?q=naruto&scope=AIRING&genre=Action&format=TV&letter=N&sort=SCORE&page=3' })
    expect(await screen.findByText('Found Show')).toBeInTheDocument()
    const p = urls[0].searchParams
    expect(Object.fromEntries(p)).toEqual({
      q: 'naruto', scope: 'AIRING', genre: 'Action', format: 'TV', letter: 'N', sort: 'SCORE', page: '2', size: '24',
    })
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Search results for “naruto”')
    expect(screen.getByRole('status')).toHaveTextContent('1 result')
  })

  it('never sends a value the API would reject, even for a hand-edited address', async () => {
    const urls = mockBrowse(() => one())
    renderWithProviders(ui, { route: '/browse?scope=NOPE&sort=SIDEWAYS&format=X&letter=%25&page=-3' })
    await screen.findByText('Found Show')
    expect(Object.fromEntries(urls[0].searchParams)).toEqual({ scope: 'ALL', sort: 'POPULARITY', page: '0', size: '24' })
  })

  it('writes a filter change into the address and goes back to page 1', async () => {
    mockBrowse(() => one())
    renderWithProviders(ui, { route: '/browse?page=4' })
    await screen.findByText('Found Show')
    await userEvent.selectOptions(await screen.findByLabelText('Genre'), 'Comedy')
    expect(screen.getByTestId('search')).toHaveTextContent('?genre=Comedy')
    expect(screen.getByTestId('search').textContent).not.toContain('page')
  })

  it('follows the natural order of a group until the visitor picks their own', async () => {
    mockBrowse(() => one())
    renderWithProviders(ui, { route: '/browse' })
    await screen.findByText('Found Show')
    await userEvent.selectOptions(screen.getByLabelText('Status'), 'FINISHED')
    expect(screen.getByTestId('search')).toHaveTextContent(/^\?scope=FINISHED$/) // RECENTLY_ENDED is implied
    await userEvent.selectOptions(screen.getByLabelText('Order'), 'SCORE')
    await userEvent.selectOptions(screen.getByLabelText('Status'), 'AIRING')
    expect(screen.getByTestId('search')).toHaveTextContent('scope=AIRING&sort=SCORE') // their choice is kept
  })

  it('filters by letter and un-filters by pressing it again', async () => {
    const urls = mockBrowse(() => one())
    renderWithProviders(ui, { route: '/browse' })
    await screen.findByText('Found Show')
    await userEvent.click(screen.getByRole('button', { name: 'K' }))
    expect(screen.getByTestId('search')).toHaveTextContent('letter=K')
    await vi.waitFor(() => expect(urls.at(-1)?.searchParams.get('sort')).toBe('TITLE'))
    await userEvent.click(screen.getByRole('button', { name: 'K' }))
    expect(screen.getByTestId('search')).toHaveTextContent(/^$/)
  })

  it('pages through the results', async () => {
    const urls = mockBrowse((url) =>
      jsonResponse(makePage([makeCard({ titleEnglish: `Page ${url.searchParams.get('page')}` })], { totalItems: 60, totalPages: 3 })),
    )
    renderWithProviders(ui, { route: '/browse' })
    expect(await screen.findByText('Page 0')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(await screen.findByText('Page 1')).toBeInTheDocument()
    expect(screen.getByTestId('search')).toHaveTextContent('?page=2') // people count from 1
    expect(urls.at(-1)?.searchParams.get('page')).toBe('1')
    expect(screen.getByRole('button', { name: 'Page 2' })).toHaveAttribute('aria-current', 'page')
  })

  it('offers a way out when nothing matches', async () => {
    mockBrowse(() => jsonResponse(makePage([], { totalItems: 0, totalPages: 0 })))
    renderWithProviders(ui, { route: '/browse?q=zzzz' })
    expect(await screen.findByText('No anime match these filters.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Clear all filters' })).toHaveAttribute('href', '/browse')
    expect(screen.getByRole('status')).toHaveTextContent('0 results')
  })

  it('shows an error with Try again, and recovers', async () => {
    let up = false
    mockBrowse(() => (up ? one('Back') : jsonResponse({ detail: 'The data is temporarily unavailable.' }, 503)))
    renderWithProviders(ui, { route: '/browse' })
    expect(await screen.findByRole('alert')).toHaveTextContent('temporarily unavailable')
    up = true
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Back')).toBeInTheDocument()
  })
})
