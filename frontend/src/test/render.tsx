import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router'
import { vi } from 'vitest'
import { shouldRetry } from '../api/client'

/**
 * Renders a component the way the app does (router + query cache) but with a fresh cache per test
 * and instant retries, so a failing request doesn't make the test wait.
 */
export function renderWithProviders(ui: ReactElement, { route = '/' }: { route?: string } = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: (n, e) => shouldRetry(n, e) && false, staleTime: 0 } },
  })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  )
}

/** Replaces fetch with a fake that answers by URL. Unknown URLs fail loudly so tests can't pass by accident. */
export function mockApi(routes: Record<string, () => Response | Promise<Response>>) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input)
    const key = Object.keys(routes).find((k) => url.startsWith(k))
    if (!key) throw new Error(`Unexpected request in test: ${url}`)
    return routes[key]()
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

export const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
