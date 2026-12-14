import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetBookmarkCache } from '../hooks/useBookmarks'
import { dayKey, weekRange } from '../lib/time'
import { makeCard, makeEntry } from '../test/fixtures'
import { jsonResponse, renderWithProviders } from '../test/render'
import Schedule from './Schedule'

beforeEach(() => {
  localStorage.clear()
  resetBookmarkCache()
  vi.useFakeTimers({ toFake: ['Date'] }) // only the clock, so promises and timers still run
  vi.setSystemTime(new Date(2026, 11, 16, 12, 0)) // Wednesday Dec 16, 2026
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function mockSchedule(entries: ReturnType<typeof makeEntry>[] | (() => Response)) {
  const urls: URL[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), 'http://x')
      urls.push(url)
      return typeof entries === 'function' ? entries() : jsonResponse(entries)
    }),
  )
  return urls
}

describe('Schedule', () => {
  it('asks for this week, Monday to Monday, and files each episode under its local day', async () => {
    const urls = mockSchedule([
      makeEntry({ anime: makeCard({ id: 1, titleEnglish: 'Monday Show' }), episode: 3, airingAt: new Date(2026, 11, 14, 9, 0).toISOString() }),
      makeEntry({ anime: makeCard({ id: 2, titleEnglish: 'Friday Show' }), episode: 8, airingAt: new Date(2026, 11, 18, 21, 30).toISOString() }),
    ])
    renderWithProviders(<Schedule />, { route: '/schedule' })
    expect(await screen.findByText('Monday Show')).toBeInTheDocument()

    const { from, to } = weekRange(0, new Date(2026, 11, 16))
    expect(urls[0].searchParams.get('from')).toBe(from.toISOString())
    expect(urls[0].searchParams.get('to')).toBe(to.toISOString())

    const monday = screen.getByRole('region', { name: /Monday, Dec 14/ })
    expect(within(monday).getByText('Monday Show')).toBeInTheDocument()
    expect(within(monday).getByText('Ep 3')).toBeInTheDocument()
    expect(within(monday).getByText(/9:00 AM · aired/)).toBeInTheDocument()
    const friday = screen.getByRole('region', { name: /Friday, Dec 18/ })
    expect(within(friday).getByText(/9:30 PM/)).toBeInTheDocument()
    expect(within(friday).queryByText(/aired/)).not.toBeInTheDocument() // in the future
    expect(within(screen.getByRole('region', { name: /Tuesday/ })).getByText('No episodes listed.')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: /Wednesday/ })).getByText('Today')).toBeInTheDocument()
  })

  it('moves a week at a time and can come back', async () => {
    const urls = mockSchedule([])
    renderWithProviders(<Schedule />, { route: '/schedule' })
    await screen.findAllByText('No episodes listed.')
    await userEvent.click(screen.getByRole('button', { name: /Next week/ }))
    await vi.waitFor(() => expect(urls.length).toBe(2))
    expect(dayKey(new Date(urls[1].searchParams.get('from')!))).toBe('2026-12-21')
    await userEvent.click(screen.getByRole('button', { name: 'This week' }))
    await vi.waitFor(() => expect(screen.getByText(/^This week ·/)).toBeInTheDocument())
  })

  it('stops at the edge of the range instead of asking for far-away weeks', async () => {
    mockSchedule([])
    renderWithProviders(<Schedule />, { route: '/schedule?week=99' })
    await screen.findAllByText('No episodes listed.')
    expect(screen.getByRole('button', { name: /Next week/ })).toBeDisabled()
  })

  it('shows an error with Try again when the API is down', async () => {
    mockSchedule(() => jsonResponse({ detail: 'The data is temporarily unavailable.' }, 503))
    renderWithProviders(<Schedule />, { route: '/schedule' })
    expect(await screen.findByRole('alert')).toHaveTextContent('temporarily unavailable')
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })
})
