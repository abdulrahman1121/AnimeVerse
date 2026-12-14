import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, apiGet, buildUrl, shouldRetry } from './client'

afterEach(() => vi.unstubAllGlobals())

function stubFetch(impl: (url: string, init?: RequestInit) => Promise<Response>) {
  const fn = vi.fn(impl)
  vi.stubGlobal('fetch', fn)
  return fn
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

describe('buildUrl', () => {
  it('leaves out null, undefined and empty values and encodes the rest', () => {
    expect(buildUrl('/api/x', { a: 1, b: undefined, c: null, d: '', e: 'one piece', f: false })).toBe(
      '/api/x?a=1&e=one+piece&f=false',
    )
    expect(buildUrl('/api/x')).toBe('/api/x')
    expect(buildUrl('/api/x', { q: '' })).toBe('/api/x')
  })

  it('encodes characters that could change the meaning of the URL', () => {
    expect(buildUrl('/api/x', { q: 'a&b=c#d' })).toBe('/api/x?q=a%26b%3Dc%23d')
  })
})

describe('apiGet', () => {
  it('returns the parsed JSON and asks for JSON', async () => {
    const fetchMock = stubFetch(async () => json({ ok: true }))
    await expect(apiGet('/api/meta')).resolves.toEqual({ ok: true })
    expect(fetchMock.mock.calls[0][1]?.headers).toEqual({ Accept: 'application/json' })
  })

  it('turns an error status into an ApiError carrying the problem detail', async () => {
    stubFetch(async () => json({ title: 'Not found', detail: 'No anime with id 5', status: 404 }, 404))
    const error = await apiGet('/api/anime/5').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ kind: 'http', status: 404, message: 'No anime with id 5' })
  })

  it('falls back to the title, then to a generic message, when the error body is odd', async () => {
    stubFetch(async () => json({ title: 'Bad Request' }, 400))
    await expect(apiGet('/x')).rejects.toMatchObject({ message: 'Bad Request' })
    stubFetch(async () => new Response('<html>oops</html>', { status: 500 }))
    await expect(apiGet('/x')).rejects.toMatchObject({ kind: 'http', status: 500, message: expect.stringContaining('500') })
  })

  it('gives a friendly message when a proxy in front of a stopped backend answers 502, 503 or 504', async () => {
    for (const status of [502, 503, 504]) {
      stubFetch(async () => new Response('<html>Bad gateway</html>', { status }))
      await expect(apiGet('/x')).rejects.toMatchObject({
        kind: 'http',
        status,
        message: 'The service is temporarily unavailable. Please try again in a moment.',
      })
    }
  })

  it('reports an unreachable server as a network error', async () => {
    stubFetch(async () => {
      throw new TypeError('Failed to fetch')
    })
    await expect(apiGet('/x')).rejects.toMatchObject({ kind: 'network' })
  })

  it('reports a slow server as a timeout', async () => {
    stubFetch(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'TimeoutError')))
        }),
    )
    await expect(apiGet('/x', undefined, { timeoutMs: 20 })).rejects.toMatchObject({ kind: 'timeout' })
  })

  it('passes a cancellation through untouched instead of calling it an error to show', async () => {
    const controller = new AbortController()
    stubFetch(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
        }),
    )
    const pending = apiGet('/x', undefined, { signal: controller.signal })
    controller.abort()
    const error = await pending.catch((e: unknown) => e)
    expect(error).not.toBeInstanceOf(ApiError)
    expect((error as DOMException).name).toBe('AbortError')
  })

  it('reports a 200 that is not JSON as a parse error', async () => {
    stubFetch(async () => new Response('<html>hi</html>', { status: 200 }))
    await expect(apiGet('/x')).rejects.toMatchObject({ kind: 'parse' })
  })
})

describe('shouldRetry', () => {
  const http = (status: number) => new ApiError('http', 'x', status)

  it('retries trouble that can clear up, at most twice', () => {
    expect(shouldRetry(0, new ApiError('network', 'x'))).toBe(true)
    expect(shouldRetry(1, new ApiError('timeout', 'x'))).toBe(true)
    expect(shouldRetry(0, http(503))).toBe(true)
    expect(shouldRetry(2, http(503))).toBe(false)
  })

  it('never retries a request that is itself wrong, or an answer we cannot read', () => {
    expect(shouldRetry(0, http(400))).toBe(false)
    expect(shouldRetry(0, http(404))).toBe(false)
    expect(shouldRetry(0, new ApiError('parse', 'x', 200))).toBe(false)
    expect(shouldRetry(0, new Error('bug'))).toBe(false)
  })
})
