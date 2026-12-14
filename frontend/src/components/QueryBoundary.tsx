import type { ReactNode } from 'react'
import { ApiError } from '../api/client'
import './states.css'

interface Props {
  isPending: boolean
  error: unknown
  isFetching?: boolean
  onRetry: () => void
  isEmpty: boolean
  /** What to show while the first load is running. */
  skeleton: ReactNode
  emptyText: string
  children: ReactNode
}

/**
 * Every data block on the site has the same four states, so they live in one place:
 * loading (a skeleton the size of the real content, so the page doesn't jump), failed (the
 * server's message and a Try again button), empty (a sentence, never a blank hole), and the data.
 */
export function QueryBoundary({ isPending, error, isFetching, onRetry, isEmpty, skeleton, emptyText, children }: Props) {
  if (isPending) {
    return (
      <div aria-busy="true" aria-live="polite">
        <span className="visually-hidden">Loading…</span>
        {skeleton}
      </div>
    )
  }
  if (error) {
    return (
      <div className="state-box" role="alert">
        <p>{error instanceof ApiError ? error.message : 'Something went wrong.'}</p>
        <button type="button" className="btn" onClick={onRetry} disabled={isFetching}>
          {isFetching ? 'Trying…' : 'Try again'}
        </button>
      </div>
    )
  }
  if (isEmpty) {
    return <p className="state-box state-empty">{emptyText}</p>
  }
  return <>{children}</>
}
