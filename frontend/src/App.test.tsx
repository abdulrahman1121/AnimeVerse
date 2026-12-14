import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { jsonResponse, mockApi, renderWithProviders } from './test/render'

afterEach(() => vi.unstubAllGlobals())

describe('App shell', () => {
  it('shows the data freshness once the API answers', async () => {
    mockApi({
      '/api/meta': () => jsonResponse({ lastSyncedAt: new Date(Date.now() - 2 * 3600_000).toISOString(), animeCount: 890 }),
    })
    renderWithProviders(<App />)
    expect(screen.getByRole('status')).toHaveTextContent('Checking the data')
    expect(await screen.findByText(/890 shows · updated 2 hours ago/)).toBeInTheDocument()
  })

  it('explains an outage and lets the visitor try again', async () => {
    let up = false
    mockApi({
      '/api/meta': () =>
        up
          ? jsonResponse({ lastSyncedAt: null, animeCount: 3 })
          : jsonResponse({ title: 'Temporarily unavailable', detail: 'The data is temporarily unavailable. Please try again in a moment.' }, 503),
    })
    renderWithProviders(<App />)
    expect(await screen.findByRole('alert')).toHaveTextContent('temporarily unavailable')

    up = true
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText(/3 shows · waiting for the first update/)).toBeInTheDocument()
  })

  it('shows a not-found message for an unknown page', () => {
    mockApi({ '/api/meta': () => jsonResponse({ lastSyncedAt: null, animeCount: 0 }) })
    renderWithProviders(<App />, { route: '/nope' })
    expect(screen.getByText('Page not found.')).toBeInTheDocument()
  })
})
