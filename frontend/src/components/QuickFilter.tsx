import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { useGenres } from '../api/queries'
import type { BrowseScope, BrowseSort } from '../api/types'
import { SearchIcon } from './Icons'
import './sidebar.css'

const SCOPES: [BrowseScope, string][] = [
  ['ALL', 'All'],
  ['AIRING', 'Airing'],
  ['FINISHED', 'Finished this year'],
  ['UPCOMING', 'Upcoming'],
]
const FORMATS: [string, string][] = [
  ['', 'All'],
  ['TV', 'TV'],
  ['MOVIE', 'Movie'],
  ['OVA', 'OVA'],
  ['ONA', 'ONA'],
  ['SPECIAL', 'Special'],
  ['TV_SHORT', 'TV Short'],
]
const SORTS: [BrowseSort, string][] = [
  ['POPULARITY', 'Most popular'],
  ['SCORE', 'Top rated'],
  ['NEWEST', 'Newest'],
  ['TITLE', 'Title A–Z'],
]

/** Sidebar form: picks the filters and sends the visitor to the browse page with them in the URL. */
export function QuickFilter() {
  const navigate = useNavigate()
  const genres = useGenres()
  const [genre, setGenre] = useState('')
  const [scope, setScope] = useState<BrowseScope>('ALL')
  const [format, setFormat] = useState('')
  const [sort, setSort] = useState<BrowseSort>('POPULARITY')

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    const params = new URLSearchParams()
    if (genre) params.set('genre', genre)
    if (scope !== 'ALL') params.set('scope', scope)
    if (format) params.set('format', format)
    if (sort !== 'POPULARITY') params.set('sort', sort)
    const query = params.toString()
    navigate(query ? `/browse?${query}` : '/browse')
  }

  return (
    <form className="widget quick-filter" onSubmit={onSubmit} aria-labelledby="quick-filter-title">
      <h2 id="quick-filter-title" className="widget-title">
        Quick filter
      </h2>
      <div className="filter-grid">
        <label>
          <span className="visually-hidden">Genre</span>
          <select value={genre} onChange={(e) => setGenre(e.target.value)} disabled={genres.isError}>
            <option value="">{genres.isError ? 'Genres unavailable' : 'Genre: all'}</option>
            {genres.data?.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="visually-hidden">Status</span>
          <select value={scope} onChange={(e) => setScope(e.target.value as BrowseScope)}>
            {SCOPES.map(([value, label]) => (
              <option key={value} value={value}>
                {value === 'ALL' ? 'Status: all' : label}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="visually-hidden">Type</span>
          <select value={format} onChange={(e) => setFormat(e.target.value)}>
            {FORMATS.map(([value, label]) => (
              <option key={value} value={value}>
                {value === '' ? 'Type: all' : label}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="visually-hidden">Order</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as BrowseSort)}>
            {SORTS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <button type="submit" className="btn filter-submit">
        <SearchIcon /> Search
      </button>
    </form>
  )
}
