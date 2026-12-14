/**
 * The one place that talks HTTP. Everything that can go wrong with a request is turned into an
 * ApiError with a `kind`, so screens can show the right message and the query layer can decide
 * whether trying again could help:
 *
 *   network  the server could not be reached (offline, server down)      -> retry
 *   timeout  no answer within the time limit                             -> retry
 *   http     the server answered with an error status (400, 404, 503...)  -> retry only 5xx
 *   parse    the server answered 200 but not with JSON we can read       -> don't retry
 */
export type ApiErrorKind = 'network' | 'timeout' | 'http' | 'parse'

export class ApiError extends Error {
  readonly kind: ApiErrorKind
  readonly status: number | null

  constructor(kind: ApiErrorKind, message: string, status: number | null = null) {
    super(message)
    this.name = 'ApiError'
    this.kind = kind
    this.status = status
  }
}

type ParamValue = string | number | boolean | null | undefined
export type Params = Record<string, ParamValue>

export const DEFAULT_TIMEOUT_MS = 10_000

/** Builds "/api/x?a=1&b=2", leaving out null, undefined and empty values. */
export function buildUrl(path: string, params?: Params): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value !== null && value !== undefined && value !== '') {
      search.set(key, String(value))
    }
  }
  const query = search.toString()
  return query ? `${path}?${query}` : path
}

interface GetOptions {
  /** React Query passes one so a request is cancelled when the screen no longer needs it. */
  signal?: AbortSignal
  timeoutMs?: number
}

export async function apiGet<T>(path: string, params?: Params, options: GetOptions = {}): Promise<T> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const timeout = AbortSignal.timeout(timeoutMs)
  const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout

  let response: Response
  try {
    response = await fetch(buildUrl(path, params), { headers: { Accept: 'application/json' }, signal })
  } catch (error) {
    if (options.signal?.aborted) {
      throw error // the caller cancelled on purpose: not a failure to report
    }
    if (timeout.aborted) {
      throw new ApiError('timeout', 'The server took too long to answer.')
    }
    throw new ApiError('network', "Can't reach the server. Check your connection and try again.")
  }

  if (!response.ok) {
    throw new ApiError('http', await problemMessage(response), response.status)
  }
  try {
    return (await response.json()) as T
  } catch {
    throw new ApiError('parse', 'The server sent something we could not read.', response.status)
  }
}

/** The backend answers errors as {title, detail, status}. Anything else gets a generic message. */
async function problemMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { detail?: unknown; title?: unknown }
    if (typeof body.detail === 'string' && body.detail) return body.detail
    if (typeof body.title === 'string' && body.title) return body.title
  } catch {
    // not JSON (for example an HTML error page from a proxy): fall through
  }
  // A proxy or CDN in front of a stopped backend answers 502/503/504 with its own (non-JSON) page.
  if ([502, 503, 504].includes(response.status)) {
    return 'The service is temporarily unavailable. Please try again in a moment.'
  }
  return `The server answered with an error (${response.status}).`
}

/**
 * React Query's retry rule. A 4xx means the request itself is wrong, so asking again gets the
 * same answer. Network trouble, timeouts and 5xx (such as a 503 while the database restarts)
 * can clear up by themselves, so try again, but only twice.
 */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (failureCount >= 2) return false
  if (!(error instanceof ApiError)) return false
  if (error.kind === 'network' || error.kind === 'timeout') return true
  return error.kind === 'http' && (error.status ?? 0) >= 500
}
