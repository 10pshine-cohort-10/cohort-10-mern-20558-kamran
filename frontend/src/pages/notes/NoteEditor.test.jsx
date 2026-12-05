import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Link, MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom'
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

function HistoryBackControl() {
  const navigate = useNavigate()
  return <button type="button" onClick={() => navigate(-1)}>Back to previous history entry</button>
}

/** @param {string} path @param {boolean} [withHistoryBack] */
function renderEditor(path, withHistoryBack = false) {
  return render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[path]}>
        <Link to="/notes/note-next/edit">Next note</Link>
        {withHistoryBack && <HistoryBackControl />}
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
    expect(screen.getByRole('textbox', { name: 'Note title' })).toBeEnabled()
    expect(screen.getByRole('textbox', { name: 'Note content' })).toHaveAttribute('contenteditable', 'true')
  })

  it('disables title and editor while a save is pending', async () => {
    let resolveSave
    api.post.mockReturnValue(new Promise((resolve) => { resolveSave = resolve }))
    renderEditor('/notes/new')

    const titleInput = screen.getByRole('textbox', { name: 'Note title' })
    const editor = screen.getByRole('textbox', { name: 'Note content' })
    fireEvent.change(titleInput, { target: { value: 'Pending save' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }))

    expect(titleInput).toBeDisabled()
    expect(editor).toHaveAttribute('contenteditable', 'false')
    resolveSave({ data: { note: { _id: 'new-note' } } })
    expect(await screen.findByRole('heading', { name: 'Dashboard route' })).toBeInTheDocument()
  })

  it('does not navigate after returning to the original history entry while a save is pending', async () => {
    let resolveSave
    const saveRequest = new Promise((resolve) => {
      resolveSave = resolve
    })
    api.patch.mockReturnValue(saveRequest)
    api.get
      .mockResolvedValueOnce({ data: { note: { _id: 'note-original', title: 'Original', content: '<p>Original note</p>' } } })
      .mockResolvedValueOnce({ data: { note: { _id: 'note-next', title: 'Next', content: '<p>Next note</p>' } } })
      .mockResolvedValueOnce({ data: { note: { _id: 'note-original', title: 'Original', content: '<p>Original note</p>' } } })
    renderEditor('/notes/note-original/edit', true)
    fireEvent.change(await screen.findByRole('textbox', { name: 'Note title' }), { target: { value: 'Abandoned note' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }))

    fireEvent.click(screen.getByRole('link', { name: 'Next note' }))
    expect(await screen.findByRole('textbox', { name: 'Note title' })).toHaveValue('Next')
    fireEvent.click(screen.getByRole('button', { name: 'Back to previous history entry' }))
    expect(await screen.findByRole('textbox', { name: 'Note title' })).toHaveValue('Original')

    await act(async () => {
      resolveSave({ data: { note: { _id: 'new-note' } } })
      await saveRequest
    })
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save note' })).toBeEnabled())
    expect(screen.getByRole('textbox', { name: 'Note title' })).toHaveValue('Original')
    expect(screen.queryByRole('heading', { name: 'Dashboard route' })).not.toBeInTheDocument()
  })

  it('resets undo history when switching to another loaded note', async () => {
    api.get
      .mockResolvedValueOnce({ data: { note: { _id: 'note-first', title: 'First', content: '<p>First note</p>' } } })
      .mockResolvedValueOnce({ data: { note: { _id: 'note-next', title: 'Next', content: '<p>Next note</p>' } } })
    renderEditor('/notes/note-first/edit')

    const editor = await screen.findByRole('textbox', { name: 'Note content' })
    fireEvent.keyDown(editor, { key: 'a', code: 'KeyA', ctrlKey: true })
    fireEvent.mouseDown(screen.getByRole('button', { name: 'Bold' }))
    fireEvent.click(screen.getByRole('button', { name: 'Bold' }))
    expect(screen.getByRole('button', { name: 'Undo' })).toBeEnabled()

    fireEvent.click(screen.getByRole('link', { name: 'Next note' }))
    expect(await screen.findByRole('textbox', { name: 'Note content' })).toHaveTextContent('Next note')
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled()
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

  it('applies italic formatting to selected text through the toolbar and saves the mark', async () => {
    api.get.mockResolvedValue({
      data: { note: { _id: 'note-format', title: 'Formatting', content: '<p>Italic selection</p>' } },
    })
    api.patch.mockResolvedValue({ data: { note: { _id: 'note-format' } } })

    renderEditor('/notes/note-format/edit')
    const editor = await screen.findByRole('textbox', { name: 'Note content' })
    await screen.findByText('Italic selection')
    fireEvent.keyDown(editor, { key: 'a', code: 'KeyA', ctrlKey: true })

    fireEvent.mouseDown(screen.getByRole('button', { name: 'Italic' }))
    fireEvent.click(screen.getByRole('button', { name: 'Italic' }))

    expect(editor.querySelector('em')?.textContent).toBe('Italic selection')
    expect(screen.getByRole('button', { name: 'Italic' })).toHaveAttribute('aria-pressed', 'true')

    fireEvent.change(screen.getByRole('textbox', { name: 'Note title' }), { target: { value: 'Italic note' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }))

    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/notes/note-format', {
      title: 'Italic note',
      content: '<p><em>Italic selection</em></p>',
    }))
  })

  it('applies italic formatting to selected text with Ctrl+I', async () => {
    api.get.mockResolvedValue({
      data: { note: { _id: 'note-format', title: 'Formatting', content: '<p>Keyboard selection</p>' } },
    })
    renderEditor('/notes/note-format/edit')
    const editor = await screen.findByRole('textbox', { name: 'Note content' })
    await screen.findByText('Keyboard selection')
    fireEvent.keyDown(editor, { key: 'a', code: 'KeyA', ctrlKey: true })

    fireEvent.keyDown(editor, { key: 'i', code: 'KeyI', ctrlKey: true })

    expect(editor.querySelector('em')?.textContent).toBe('Keyboard selection')
    expect(screen.getByRole('button', { name: 'Italic' })).toHaveAttribute('aria-pressed', 'true')
  })

  it.each([
    ['Bullet list', 'ul', '<ul><li><p>List item</p></li></ul><p></p>'],
    ['Numbered list', 'ol', '<ol><li><p>List item</p></li></ol><p></p>'],
  ])(
    'applies %s formatting to selected text and saves the list markup',
    /** @param {string} label @param {'ul' | 'ol'} listTag @param {string} expectedContent */
    async (label, listTag, expectedContent) => {
    api.get.mockResolvedValue({
      data: { note: { _id: 'note-format', title: 'Formatting', content: '<p>List item</p>' } },
    })
    api.patch.mockResolvedValue({ data: { note: { _id: 'note-format' } } })

    renderEditor('/notes/note-format/edit')
    const editor = await screen.findByRole('textbox', { name: 'Note content' })
    await screen.findByText('List item')
    fireEvent.keyDown(editor, { key: 'a', code: 'KeyA', ctrlKey: true })

    fireEvent.mouseDown(screen.getByRole('button', { name: label }))
    fireEvent.click(screen.getByRole('button', { name: label }))

    expect(editor.querySelector(listTag)?.textContent).toBe('List item')
    fireEvent.change(screen.getByRole('textbox', { name: 'Note title' }), { target: { value: 'List note' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }))

    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/notes/note-format', {
      title: 'List note',
      content: expectedContent,
    }))
    },
  )
})
