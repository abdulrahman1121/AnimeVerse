import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetBookmarkCache } from '../hooks/useBookmarks'
import { makeCard, makeEntry, makePage, makeSpotlight } from '../test/fixtures'
import { jsonResponse, renderWithProviders } from '../test/render'
import Home from './Home'

beforeEach(() => {
  localStorage.clear()
  resetBookmarkCache()
})
afterEach(() => vi.unstubAllGlobals())

const problem = () => jsonResponse({ title: 'Temporarily unavailable', detail: 'The data is temporarily unavailable.' }, 503)

function browseByScope(overrides: Record<string, () => Response> = {}) {
  return (input: string) => {
    const scope = new URL(input, 'http://x').searchParams.get('scope') ?? 'ALL'
    const sort = new URL(input, 'http://x').searchParams.get('sort')
    if (overrides[scope]) return overrides[scope]()
    if (sort === 'SCORE') {
      return jsonResponse(makePage([makeCard({ id: 90, titleEnglish: 'Top One', averageScore: 91 })]))
    }
    const label = { AIRING: 'Airing Show', FINISHED: 'Finished Show', UPCOMING: 'Upcoming Show' }[scope] ?? 'Other'
    return jsonResponse(makePage([makeCard({ id: scope.length, titleEnglish: label })]))
  }
}

function mockHome(overrides: Record<string, () => Response> = {}) {
  const browse = browseByScope(overrides)
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.startsWith('/api/anime/browse')) return browse(url)
      if (url.startsWith('/api/anime/trending'))
        return jsonResponse([makeSpotlight({ anime: makeCard({ id: 50, titleEnglish: 'Hero Show' }) })])
      if (url.startsWith('/api/episodes/latest'))
        return jsonResponse([makeEntry({ anime: makeCard({ id: 60, titleEnglish: 'Latest Show' }), episode: 7 })])
      if (url.startsWith('/api/genres')) return jsonResponse(['Action', 'Comedy'])
      throw new Error(`Unexpected request in test: ${url}`)
    }),
  )
}

describe('Home', () => {
  it('shows the hero, the latest episodes and the three groups in V1 order', async () => {
    mockHome()
    renderWithProviders(<Home />)
    expect(await screen.findByRole('heading', { name: 'Hero Show', level: 2 })).toBeInTheDocument()
    expect(await screen.findByText('Latest Show')).toBeInTheDocument()
    expect(screen.getByText('Ep 7')).toBeInTheDocument()

    const headings = (await screen.findAllByRole('heading', { level: 2 })).map((h) => h.textContent)
    const order = ['Airing now', 'Finished this year', 'Upcoming'].map((t) => headings.indexOf(t))
    expect(order.every((i) => i >= 0)).toBe(true)
    expect(order).toEqual([...order].sort((a, b) => a - b)) // airing, then finished, then upcoming
    expect(await screen.findByText('Airing Show')).toBeInTheDocument()
    expect(screen.getByText('Finished Show')).toBeInTheDocument()
    expect(screen.getByText('Upcoming Show')).toBeInTheDocument()
  })

  it('keeps working when one section fails, and lets that section retry', async () => {
    let upcomingUp = false
    mockHome({ UPCOMING: () => (upcomingUp ? jsonResponse(makePage([makeCard({ id: 77, titleEnglish: 'Back Online' })])) : problem()) })
    renderWithProviders(<Home />)

    expect(await screen.findByText('Airing Show')).toBeInTheDocument() // the others loaded
    expect(screen.getByText('Finished Show')).toBeInTheDocument()
    const upcoming = screen.getByRole('region', { name: 'Upcoming' })
    expect(await within(upcoming).findByRole('alert')).toHaveTextContent('temporarily unavailable')

    upcomingUp = true
    await userEvent.click(within(upcoming).getByRole('button', { name: 'Try again' }))
    expect(await within(upcoming).findByText('Back Online')).toBeInTheDocument()
  })

  it('says so when a group is empty', async () => {
    mockHome({ FINISHED: () => jsonResponse(makePage([])) })
    renderWithProviders(<Home />)
    expect(await screen.findByText('No show has finished yet this year.')).toBeInTheDocument()
  })

  it('links each group to the matching browse page', async () => {
    mockHome()
    renderWithProviders(<Home />)
    await screen.findByText('Airing Show')
    const airing = screen.getByRole('region', { name: 'Airing now' })
    expect(within(airing).getByRole('link', { name: 'View all' })).toHaveAttribute('href', '/browse?scope=AIRING&sort=NEWEST')
  })

  it('shows the top list and switches its group', async () => {
    mockHome()
    renderWithProviders(<Home />)
    expect(await screen.findByText('Top One')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', { name: 'Finished' }))
    expect(screen.getByRole('tab', { name: 'Finished' })).toHaveAttribute('aria-selected', 'true')
  })
})
