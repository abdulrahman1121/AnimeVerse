import { useQuery } from '@tanstack/react-query'
import { ApiError } from '../api/client'
import { fetchMeta, keys } from '../api/queries'
import { relativeTime } from '../lib/time'

/** "890 shows · updated 2 hours ago", with its own loading and failure states and a retry button. */
export function SiteStatus() {
  const { data, error, isPending, refetch, isFetching } = useQuery({
    queryKey: keys.meta,
    queryFn: ({ signal }) => fetchMeta(signal),
  })

  if (isPending) {
    return <p role="status">Checking the data…</p>
  }
  if (error) {
    return (
      <p role="alert">
        {error instanceof ApiError ? error.message : 'Something went wrong.'}{' '}
        <button type="button" onClick={() => void refetch()} disabled={isFetching}>
          Try again
        </button>
      </p>
    )
  }
  const updated = data.lastSyncedAt ? ` · updated ${relativeTime(data.lastSyncedAt)}` : ' · waiting for the first update'
  return (
    <p>
      {data.animeCount} shows{updated}
    </p>
  )
}
