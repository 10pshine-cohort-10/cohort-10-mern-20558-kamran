import { beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import AuthContext from '../../context/AuthContext.jsx'
import api from '../../services/api.js'
import Dashboard from './Dashboard.jsx'

jest.mock('../../services/api.js', () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    delete: jest.fn(),
  },
}))

const auth = {
  user: { id: 'user-1', name: 'Taylor Reed', email: 'taylor@example.com' },
  loading: false,
  sessionError: '',
  retrySession: jest.fn(),
  login: jest.fn(),
  logout: jest.fn(),
}

/** @type {import('../../types').AuthContextValue} */
const authFixture = auth

/** @type {import('jest-mock').Mocked<typeof api>} */
const apiMock = jest.mocked(api)

/** @param {{ notice?: string } | null} [state] @returns {import('@testing-library/react').RenderResult} */
function renderDashboard(state = null) {
  return render(
    <AuthContext.Provider value={authFixture}>
      <MemoryRouter initialEntries={[{ pathname: '/dashboard', state }]}>
        <Link to="/away">Leave dashboard</Link>
        <Routes>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/away" element={<h1>Away from dashboard</h1>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

function deferred() {
  /** @type {(value: Awaited<ReturnType<typeof api.get>>) => void} */
  let resolve = () => {}
  /** @type {(reason: unknown) => void} */
  let reject = () => {}
  const promise = new Promise((resolvePromise, rejectPromise) => {
    resolve = resolvePromise
    reject = rejectPromise
  })
  return { promise, resolve, reject }
}

beforeEach(() => {
  jest.clearAllMocks()
})

beforeAll(() => {
  /** @this {HTMLDialogElement} @returns {void} */
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute('open', '')
  }
  /** @this {HTMLDialogElement} @returns {void} */
  HTMLDialogElement.prototype.close = function close() {
    this.removeAttribute('open')
  }
})

describe('notes dashboard', () => {
  it('shows a loading state while notes are being fetched', () => {
    apiMock.get.mockReturnValue(new Promise(() => {}))

    renderDashboard()

    expect(screen.getByRole('status')).toHaveTextContent('Loading your notes')
  })

  it('shows a helpful empty state when the user has no notes', async () => {
    apiMock.get.mockResolvedValue({ data: { notes: [] } })

    renderDashboard()

    expect(await screen.findByRole('heading', { name: 'Start with a thought.' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Create your first note' })).toHaveAttribute('href', '/notes/new')
  })

  it('displays fetched notes with a readable content preview and updated date', async () => {
    apiMock.get.mockResolvedValue({
      data: {
        notes: [{
          _id: 'note-1',
          title: 'Project outline',
          content: '<p>First draft for the launch plan.</p>',
          updatedAt: '2026-03-12T10:00:00.000Z',
        }],
      },
    })

    renderDashboard()

    expect(await screen.findByText('Project outline')).toBeInTheDocument()
    expect(screen.getByText('First draft for the launch plan.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Project outline First draft for the launch plan.' }))
      .toHaveAttribute('href', '/notes/note-1/edit')
    expect(screen.getByText(/Updated/)).toBeInTheDocument()
  })

  it('filters by title and content, shows empty results, and formats all date cases', async () => {
    const year = new Date().getFullYear()
    apiMock.get.mockResolvedValue({
      data: {
        notes: [
          { _id: 'current', title: 'Planning outline', content: '<p>Launch schedule</p>', updatedAt: `${year}-05-12T10:00:00.000Z` },
          { _id: 'previous', title: 'Archive', content: '<p>Searchable history</p>', updatedAt: `${year - 2}-05-12T10:00:00.000Z` },
          { _id: 'invalid', title: 'Undated thought', content: null, updatedAt: 'not-a-date' },
        ],
      },
    })

    renderDashboard()
    expect(await screen.findByText('Planning outline')).toBeInTheDocument()
    const updatedTimes = screen.getAllByRole('time')
    expect(updatedTimes).toHaveLength(2)
    expect(updatedTimes[0].textContent).not.toContain(String(year))
    expect(updatedTimes[1].textContent).toContain(String(year - 2))
    expect(screen.getByText('No additional details')).toBeInTheDocument()

    const search = screen.getByRole('searchbox', { name: 'Search notes' })
    fireEvent.change(search, { target: { value: 'planning' } })
    expect(screen.getByText('Planning outline')).toBeInTheDocument()
    expect(screen.queryByText('Archive')).not.toBeInTheDocument()

    fireEvent.change(search, { target: { value: 'searchable history' } })
    expect(screen.getByText('Archive')).toBeInTheDocument()
    expect(screen.queryByText('Planning outline')).not.toBeInTheDocument()

    fireEvent.change(search, { target: { value: 'nothing matches' } })
    expect(screen.getByText(/No notes match/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }))
    expect(screen.getByText('Undated thought')).toBeInTheDocument()
  })

  it('shows an API error and allows retrying the request', async () => {
    apiMock.get
      .mockRejectedValueOnce({ response: { data: { message: 'Notes service is unavailable.' } } })
      .mockResolvedValueOnce({ data: { notes: [] } })

    renderDashboard()

    expect(await screen.findByRole('alert')).toHaveTextContent('Notes service is unavailable.')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'Start with a thought.' })).toBeInTheDocument()
    expect(apiMock.get).toHaveBeenCalledTimes(2)
  })

  it('confirms deletion and removes the note from the list after success', async () => {
    apiMock.get.mockResolvedValue({
      data: { notes: [{ _id: 'note-2', title: 'Meeting notes', content: '<p>Decisions</p>', updatedAt: '2026-02-01' }] },
    })
    apiMock.delete.mockResolvedValue({ data: { message: 'Note deleted successfully.' } })

    renderDashboard()

    fireEvent.click(await screen.findByRole('button', { name: 'Delete Meeting notes' }))
    expect(screen.getByRole('dialog', { name: 'Delete this note?' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Delete note' }))

    await waitFor(() => expect(screen.queryByText('Meeting notes')).not.toBeInTheDocument())
    expect(apiMock.delete).toHaveBeenCalledWith('/notes/note-2')
    expect(screen.getByRole('status')).toHaveTextContent('Note deleted.')
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss message' }))
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('closes the delete dialog without deleting when the user keeps the note', async () => {
    apiMock.get.mockResolvedValue({
      data: { notes: [{ _id: 'note-keep', title: 'Keep this note', content: '', updatedAt: '2026-02-01' }] },
    })
    renderDashboard()

    fireEvent.click(await screen.findByRole('button', { name: 'Delete Keep this note' }))
    fireEvent.click(screen.getByRole('button', { name: 'Keep note' }))

    expect(screen.queryByRole('dialog', { name: 'Delete this note?' })).not.toBeInTheDocument()
    expect(screen.getByText('Keep this note')).toBeInTheDocument()
    expect(apiMock.delete).not.toHaveBeenCalled()
  })

  it('shows and dismisses a notice supplied by navigation state', async () => {
    apiMock.get.mockResolvedValue({ data: { notes: [] } })
    renderDashboard({ notice: 'Changes saved.' })

    expect(await screen.findByRole('status')).toHaveTextContent('Changes saved.')
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss message' }))
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('ignores a pending successful notes response after leaving the dashboard', async () => {
    const request = deferred()
    apiMock.get.mockReturnValue(request.promise)
    renderDashboard()
    await waitFor(() => expect(apiMock.get).toHaveBeenCalledWith('/notes'))

    fireEvent.click(screen.getByRole('link', { name: 'Leave dashboard' }))
    expect(screen.getByRole('heading', { name: 'Away from dashboard' })).toBeInTheDocument()
    await act(async () => {
      request.resolve({ data: { notes: [{ _id: 'stale', title: 'Stale result', content: '', updatedAt: '' }] } })
      await request.promise
    })
    expect(screen.getByRole('heading', { name: 'Away from dashboard' })).toBeInTheDocument()
    expect(screen.queryByText('Stale result')).not.toBeInTheDocument()
  })

  it('ignores a pending failed notes response after leaving the dashboard', async () => {
    const request = deferred()
    apiMock.get.mockReturnValue(request.promise)
    renderDashboard()
    await waitFor(() => expect(apiMock.get).toHaveBeenCalledWith('/notes'))

    fireEvent.click(screen.getByRole('link', { name: 'Leave dashboard' }))
    await act(async () => {
      request.reject({ response: { data: { message: 'Stale failure.' } } })
      await request.promise.catch(() => {})
    })
    expect(screen.getByRole('heading', { name: 'Away from dashboard' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('shows a delete error and closes the confirmation dialog after failure', async () => {
    apiMock.get.mockResolvedValue({
      data: { notes: [{ _id: 'note-4', title: 'Failed delete', content: '', updatedAt: '2026-02-01' }] },
    })
    apiMock.delete.mockRejectedValue({ response: { data: { message: 'Unable to delete this note.' } } })

    renderDashboard()

    fireEvent.click(await screen.findByRole('button', { name: 'Delete Failed delete' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete note' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Unable to delete this note.')
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Delete this note?' })).not.toBeInTheDocument())
    expect(screen.getByText('Failed delete')).toBeInTheDocument()
  })

  it('removes a note that was already deleted on the server', async () => {
    apiMock.get.mockResolvedValue({
      data: { notes: [{ _id: 'note-5', title: 'Already removed', content: '', updatedAt: '2026-02-01' }] },
    })
    apiMock.delete.mockRejectedValue({ response: { status: 404, data: { message: 'Note not found.' } } })

    renderDashboard()

    fireEvent.click(await screen.findByRole('button', { name: 'Delete Already removed' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete note' }))

    await waitFor(() => expect(screen.queryByText('Already removed')).not.toBeInTheDocument())
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Start with a thought.' })).toBeInTheDocument()
  })
})
