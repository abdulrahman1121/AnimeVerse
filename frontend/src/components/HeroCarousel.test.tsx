import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { makeCard, makeSpotlight } from '../test/fixtures'
import { jsonResponse, mockApi, renderWithProviders } from '../test/render'
import { HeroCarousel, Slides } from './HeroCarousel'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const slides = [
  makeSpotlight({ anime: makeCard({ id: 1, titleEnglish: 'First Show' }) }),
  makeSpotlight({ anime: makeCard({ id: 2, titleEnglish: 'Second Show' }), synopsis: null, studio: null }),
  makeSpotlight({ anime: makeCard({ id: 3, titleEnglish: 'Third Show' }) }),
]

describe('Slides', () => {
  it('starts on the first slide and moves with the arrows, wrapping around', async () => {
    renderWithProviders(<Slides slides={slides} />)
    expect(screen.getByRole('heading', { name: 'First Show', level: 2 })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Next slide' }))
    expect(screen.getByRole('heading', { name: 'Second Show' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Previous slide' }))
    await userEvent.click(screen.getByRole('button', { name: 'Previous slide' }))
    expect(screen.getByRole('heading', { name: 'Third Show' })).toBeInTheDocument() // wrapped to the end
  })

  it('jumps to a slide from the dots and marks the current one', async () => {
    renderWithProviders(<Slides slides={slides} />)
    await userEvent.click(screen.getByRole('button', { name: /Show slide 3/ }))
    expect(screen.getByRole('heading', { name: 'Third Show' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Show slide 3/ })).toHaveAttribute('aria-current', 'true')
  })

  it('leaves out the summary and studio when the show has none', async () => {
    renderWithProviders(<Slides slides={slides} />)
    await userEvent.click(screen.getByRole('button', { name: 'Next slide' }))
    expect(screen.queryByText('Summary')).not.toBeInTheDocument()
    expect(screen.queryByText('Studio X')).not.toBeInTheDocument()
  })

  it('advances by itself, and stops while the pointer is over it', () => {
    vi.useFakeTimers()
    renderWithProviders(<Slides slides={slides} />)
    act(() => void vi.advanceTimersByTime(7100))
    expect(screen.getByRole('heading', { name: 'Second Show' })).toBeInTheDocument()

    const hero = screen.getByRole('group', { name: 'Featured anime' })
    act(() => void hero.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })))
    // React's onMouseEnter listens to mouseover on the document
    act(() => void vi.advanceTimersByTime(30_000))
    expect(screen.getByRole('heading', { name: 'Second Show' })).toBeInTheDocument()
  })

  it('does not auto-advance when the visitor asked for less motion', () => {
    vi.useFakeTimers()
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    renderWithProviders(<Slides slides={slides} />)
    act(() => void vi.advanceTimersByTime(30_000))
    expect(screen.getByRole('heading', { name: 'First Show' })).toBeInTheDocument()
  })

  it('shows no arrows or dots for a single slide', () => {
    renderWithProviders(<Slides slides={[slides[0]]} />)
    expect(screen.queryByRole('button', { name: 'Next slide' })).not.toBeInTheDocument()
  })
})

describe('HeroCarousel', () => {
  it('offers a retry when the trending request fails', async () => {
    let up = false
    mockApi({
      '/api/anime/trending': () => (up ? jsonResponse(slides) : jsonResponse({ detail: 'The data is temporarily unavailable.' }, 503)),
    })
    renderWithProviders(<HeroCarousel />)
    expect(await screen.findByRole('alert')).toHaveTextContent('temporarily unavailable')
    up = true
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'First Show' })).toBeInTheDocument()
  })

  it('says so when nothing is featured', async () => {
    mockApi({ '/api/anime/trending': () => jsonResponse([]) })
    renderWithProviders(<HeroCarousel />)
    expect(await screen.findByText('Nothing is featured right now.')).toBeInTheDocument()
  })
})
