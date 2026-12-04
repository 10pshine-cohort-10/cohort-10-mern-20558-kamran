import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import AuthContext from '../../context/AuthContext.jsx'
import api from '../../services/api.js'
import NoteEditor from './NoteEditor.jsx'

jest.mock('../../services/api.js', () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    post: jest.fn(),
    patch: jest.fn(),
  },
}))

const auth = { user: { id: 'user-1', name: 'Taylor Reed', email: 'taylor@example.com' }, logout: jest.fn() }

function renderEditor(path) {
  return render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/notes/new" element={<NoteEditor />} />
          <Route path="/notes/:id/edit" element={<NoteEditor />} />
          <Route path="/dashboard" element={<h1>Dashboard route</h1>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

beforeEach(() => {
  jest.clearAllMocks()
})

describe('note editor', () => {
  it('creates a note and returns to the dashboard after saving', async () => {
    api.post.mockResolvedValue({ data: { note: { _id: 'new-note' } } })

    renderEditor('/notes/new')

    fireEvent.change(screen.getByRole('textbox', { name: 'Note title' }), {
      target: { value: 'A new idea' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }))

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/notes', {
        title: 'A new idea',
        content: '<p></p>',
      })
    })
    expect(await screen.findByRole('heading', { name: 'Dashboard route' })).toBeInTheDocument()
  })

  it('loads an existing note and saves edits with PATCH', async () => {
    api.get.mockResolvedValue({
      data: { note: { _id: 'note-3', title: 'Original title', content: '<p>Saved text</p>' } },
    })
    api.patch.mockResolvedValue({ data: { note: { _id: 'note-3' } } })

    renderEditor('/notes/note-3/edit')

    const titleInput = await screen.findByRole('textbox', { name: 'Note title' })
    await waitFor(() => expect(titleInput).toHaveValue('Original title'))
    fireEvent.change(titleInput, { target: { value: 'Revised title' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }))

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/notes/note-3', {
        title: 'Revised title',
        content: '<p>Saved text</p>',
      })
    })
    expect(await screen.findByRole('heading', { name: 'Dashboard route' })).toBeInTheDocument()
  })

  it('shows a load error and a link back to the notes', async () => {
    api.get.mockRejectedValue({ response: { data: { message: 'This note is unavailable.' } } })

    renderEditor('/notes/missing-note/edit')

    expect(await screen.findByRole('alert')).toHaveTextContent('This note is unavailable.')
    expect(screen.getByRole('link', { name: 'Back to your notes' })).toHaveAttribute('href', '/dashboard')
  })

  it('reports save errors and keeps the editor open', async () => {
    api.post.mockRejectedValue({ response: { data: { message: 'Unable to save this note.' } } })

    renderEditor('/notes/new')
    fireEvent.change(screen.getByRole('textbox', { name: 'Note title' }), {
      target: { value: 'A new idea' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Unable to save this note.')
    expect(screen.getByRole('textbox', { name: 'Note title' })).toBeInTheDocument()
  })

  it('provides accessible formatting controls for rich text editing', async () => {
    api.get.mockResolvedValue({
      data: { note: { _id: 'note-format', title: 'Formatting', content: '<p>Format this sentence</p>' } },
    })

    renderEditor('/notes/note-format/edit')

    const editor = await screen.findByRole('textbox', { name: 'Note content' })
    expect(editor).toHaveAttribute('contenteditable', 'true')
    expect(screen.getByRole('toolbar', { name: 'Text formatting' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Heading 2' })).toBeEnabled()

    expect(await screen.findByText('Format this sentence')).toBeInTheDocument()
  })
})
