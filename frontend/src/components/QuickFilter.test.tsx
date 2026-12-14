import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes, useLocation } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { jsonResponse, mockApi, renderWithProviders } from '../test/render'
import { QuickFilter } from './QuickFilter'

afterEach(() => vi.unstubAllGlobals())

function Where() {
  const { pathname, search } = useLocation()
  return <p data-testid="where">{pathname + search}</p>
}

function Harness() {
  return (
    <Routes>
      <Route path="/" element={<QuickFilter />} />
      <Route path="/browse" element={<Where />} />
    </Routes>
  )
}

describe('QuickFilter', () => {
  it('sends the chosen filters to the browse page, leaving out the defaults', async () => {
    mockApi({ '/api/genres': () => jsonResponse(['Action', 'Comedy']) })
    renderWithProviders(<Harness />)
    await screen.findByRole('option', { name: 'Comedy' })

    await userEvent.selectOptions(screen.getByLabelText('Genre'), 'Comedy')
    await userEvent.selectOptions(screen.getByLabelText('Status'), 'AIRING')
    await userEvent.selectOptions(screen.getByLabelText('Order'), 'SCORE')
    await userEvent.click(screen.getByRole('button', { name: 'Search' }))
    expect(screen.getByTestId('where')).toHaveTextContent('/browse?genre=Comedy&scope=AIRING&sort=SCORE')
  })

  it('goes to a plain browse page when nothing was changed', async () => {
    mockApi({ '/api/genres': () => jsonResponse(['Action']) })
    renderWithProviders(<Harness />)
    await userEvent.click(screen.getByRole('button', { name: 'Search' }))
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/browse$/)
  })

  it('still works when the genre list cannot be loaded', async () => {
    mockApi({ '/api/genres': () => jsonResponse({ detail: 'down' }, 400) })
    renderWithProviders(<Harness />)
    expect(await screen.findByRole('option', { name: 'Genres unavailable' })).toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('Type'), 'MOVIE')
    await userEvent.click(screen.getByRole('button', { name: 'Search' }))
    expect(screen.getByTestId('where')).toHaveTextContent('/browse?format=MOVIE')
  })
})
