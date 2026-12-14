import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { resetBookmarkCache } from '../hooks/useBookmarks'
import { makeCard } from '../test/fixtures'
import { renderWithProviders } from '../test/render'
import { AnimeCard } from './AnimeCard'

beforeEach(() => {
  localStorage.clear()
  resetBookmarkCache()
})

describe('AnimeCard', () => {
  it('shows what V1 promises: title, score, episodes, season, genres, format', () => {
    renderWithProviders(<AnimeCard anime={makeCard()} />)
    expect(screen.getByRole('heading', { name: 'Gel Piyo' })).toBeInTheDocument()
    expect(screen.getByText('74')).toBeInTheDocument()
    expect(screen.getByText('Ep 4 / 12')).toBeInTheDocument()
    expect(screen.getByText('Fall 2026')).toBeInTheDocument()
    expect(screen.getByText('Comedy, Slice of Life')).toBeInTheDocument()
    expect(screen.getByText('TV')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Gel Piyo' })).toHaveAttribute('href', '/anime/1')
  })

  it('shows a NEW badge, never a made-up score, for an unrated show', () => {
    renderWithProviders(<AnimeCard anime={makeCard({ averageScore: null })} />)
    expect(screen.getByText('NEW')).toBeInTheDocument()
    expect(screen.queryByTitle('AniList average score')).not.toBeInTheDocument()
  })

  it('falls back to the romaji title when there is no English one', () => {
    renderWithProviders(<AnimeCard anime={makeCard({ titleEnglish: null })} />)
    expect(screen.getByRole('heading', { name: 'Gelpiyo' })).toBeInTheDocument()
  })

  it('shows the start date when no episode count is known yet, and nothing when neither exists', () => {
    const { unmount } = renderWithProviders(<AnimeCard anime={makeCard({ episodes: null, startDate: 'January 2027' })} />)
    expect(screen.getByText('January 2027')).toBeInTheDocument()
    unmount()
    renderWithProviders(<AnimeCard anime={makeCard({ episodes: null, startDate: null })} />)
    expect(document.querySelector('.chip-episodes')).toBeNull()
  })

  it('lets a caller replace the chip and the note (latest episodes)', () => {
    renderWithProviders(<AnimeCard anime={makeCard()} chip="Ep 9" note="3 hours ago" />)
    expect(screen.getByText('Ep 9')).toBeInTheDocument()
    expect(screen.queryByText('Ep 4 / 12')).not.toBeInTheDocument()
    expect(screen.getByText('3 hours ago')).toBeInTheDocument()
  })

  it('shows a placeholder, not a broken image, when there is no cover or it fails to load', () => {
    renderWithProviders(<AnimeCard anime={makeCard({ coverImageUrl: null })} />)
    expect(screen.getByRole('img', { name: 'No cover for Gel Piyo' })).toBeInTheDocument()
  })

  it('replaces a cover that fails to load with the placeholder', async () => {
    renderWithProviders(<AnimeCard anime={makeCard()} />)
    const img = screen.getByRole('img', { name: 'Gel Piyo' })
    img.dispatchEvent(new Event('error'))
    expect(await screen.findByRole('img', { name: 'No cover for Gel Piyo' })).toBeInTheDocument()
  })

  it('bookmarks and un-bookmarks, and remembers it', async () => {
    renderWithProviders(<AnimeCard anime={makeCard()} />)
    const button = screen.getByRole('button', { name: 'Bookmark Gel Piyo' })
    expect(button).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(button)
    expect(screen.getByRole('button', { name: 'Remove Gel Piyo from bookmarks' })).toHaveAttribute('aria-pressed', 'true')
    expect(JSON.parse(localStorage.getItem('animeverse.bookmarks.v1')!)).toEqual([1])
    await userEvent.click(screen.getByRole('button', { name: 'Remove Gel Piyo from bookmarks' }))
    expect(screen.getByRole('button', { name: 'Bookmark Gel Piyo' })).toBeInTheDocument()
  })
})
