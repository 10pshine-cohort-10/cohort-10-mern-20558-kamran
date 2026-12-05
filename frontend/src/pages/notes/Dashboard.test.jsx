import { beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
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
  logout: jest.fn(),
}

/** @typedef {{ id: string, name: string, email: string }} AuthUserFixture */
/** @typedef {{ user: AuthUserFixture, logout: import('jest-mock').Mock }} DashboardAuthFixture */
/** @type {DashboardAuthFixture} */
const authFixture = auth

/** @type {import('jest-mock').Mocked<typeof api>} */
const apiMock = jest.mocked(api)

/** @returns {import('@testing-library/react').RenderResult} */
function renderDashboard() {
  return render(
    <AuthContext.Provider value={authFixture}>
      <MemoryRouter initialEntries={['/dashboard']}>
        <Dashboard />
      </MemoryRouter>
    </AuthContext.Provider>,
  )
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
