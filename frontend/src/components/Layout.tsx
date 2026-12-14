import { useState, type FormEvent } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router'
import { useBookmarks } from '../hooks/useBookmarks'
import { SearchIcon } from './Icons'
import { Logo } from './Logo'
import { SiteStatus } from './SiteStatus'
import { SurpriseButton } from './SurpriseButton'
import './layout.css'

function SearchBox() {
  const navigate = useNavigate()
  const [text, setText] = useState('')

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    const q = text.trim()
    if (q) navigate(`/browse?q=${encodeURIComponent(q)}`)
  }

  return (
    <form className="search" role="search" onSubmit={onSubmit}>
      <input
        type="search"
        name="q"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Search anime…"
        aria-label="Search anime"
        maxLength={100}
        autoComplete="off"
      />
      <button type="submit" aria-label="Search">
        <SearchIcon width={18} height={18} />
      </button>
    </form>
  )
}

export function Layout() {
  const { count } = useBookmarks()
  return (
    <>
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <header className="site-header">
        <div className="wrap header-row">
          <Link to="/" aria-label="AnimeVerse home">
            <Logo />
          </Link>
          <SearchBox />
        </div>
      </header>
      <nav className="site-nav" aria-label="Main">
        <div className="wrap nav-row">
          <ul>
            <li>
              <NavLink to="/" end>
                Home
              </NavLink>
            </li>
            <li>
              <NavLink to="/browse">Browse A–Z</NavLink>
            </li>
            <li>
              <NavLink to="/schedule">Schedule</NavLink>
            </li>
            <li>
              <NavLink to="/bookmarks">Bookmarks{count > 0 ? ` (${count})` : ''}</NavLink>
            </li>
          </ul>
          <SurpriseButton />
        </div>
      </nav>
      <main id="main" className="wrap main">
        <Outlet />
      </main>
      <footer className="site-footer">
        <div className="wrap">
          <SiteStatus />
          <p>
            Anime data from <a href="https://anilist.co" target="_blank" rel="noreferrer">AniList</a>. AnimeVerse is an
            independent guide to what is airing, finished and coming soon: it does not host, stream or link to any video.
          </p>
        </div>
      </footer>
    </>
  )
}
