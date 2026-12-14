import { pageWindow } from '../lib/browseParams'
import './pager.css'

interface Props {
  page: number // 0-based
  totalPages: number
  onChange: (page: number) => void
}

/** Previous / numbered pages / Next. Renders nothing when everything fits on one page. */
export function Pager({ page, totalPages, onChange }: Props) {
  if (totalPages <= 1) return null
  return (
    <nav className="pager" aria-label="Pages">
      <button type="button" onClick={() => onChange(page - 1)} disabled={page === 0}>
        Previous
      </button>
      {pageWindow(page, totalPages).map((p, i) =>
        p === '…' ? (
          <span key={`gap-${i}`} className="pager-gap" aria-hidden="true">
            …
          </span>
        ) : (
          <button
            type="button"
            key={p}
            className={p === page ? 'is-current' : ''}
            aria-current={p === page ? 'page' : undefined}
            aria-label={`Page ${p + 1}`}
            onClick={() => onChange(p)}
          >
            {p + 1}
          </button>
        ),
      )}
      <button type="button" onClick={() => onChange(page + 1)} disabled={page >= totalPages - 1}>
        Next
      </button>
    </nav>
  )
}
