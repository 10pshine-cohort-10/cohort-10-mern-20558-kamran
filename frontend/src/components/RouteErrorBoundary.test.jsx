import { afterEach, describe, expect, it, jest } from '@jest/globals'
import { fireEvent, render, screen } from '@testing-library/react'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import RouteErrorBoundary from './RouteErrorBoundary.jsx'

function BrokenRoute() {
  throw new Error('Route render failed')
}

afterEach(() => {
  jest.restoreAllMocks()
})

describe('RouteErrorBoundary', () => {
  it('clears the fallback after navigation and still catches a failure on the new route', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    render(
      <MemoryRouter initialEntries={['/broken']}>
        <Link to="/working">Open working route</Link>
        <Link to="/still-broken">Open broken route</Link>
        <RouteErrorBoundary>
          <Routes>
            <Route path="/broken" element={<BrokenRoute />} />
            <Route path="/working" element={<h1>Working route</h1>} />
            <Route path="/still-broken" element={<BrokenRoute />} />
          </Routes>
        </RouteErrorBoundary>
      </MemoryRouter>,
    )

    expect(screen.getByRole('alert')).toHaveTextContent('This page could not be opened.')
    fireEvent.click(screen.getByRole('link', { name: 'Open working route' }))
    expect(await screen.findByRole('heading', { name: 'Working route' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('link', { name: 'Open broken route' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('This page could not be opened.')
  })
})
