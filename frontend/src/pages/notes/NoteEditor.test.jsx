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

/** @type {import('../../types').AuthContextValue} */
const auth = {
  user: { id: 'user-1', name: 'Taylor Reed', email: 'taylor@example.com' },
  loading: false,
  sessionError: '',
  retrySession: jest.fn(),
  login: jest.fn(),
  logout: jest.fn(),
}
const apiMock = jest.mocked(api)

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
    apiMock.post.mockResolvedValue({ data: { note: { _id: 'new-note' } } })

    renderEditor('/notes/new')

    fireEvent.change(screen.getByRole('textbox', { name: 'Note title' }), {
      target: { value: 'A new idea' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }))

    await waitFor(() => {
      expect(apiMock.post).toHaveBeenCalledWith('/notes', {
        title: 'A new idea',
        content: '<p></p>',
      })
    })
    expect(await screen.findByRole('heading', { name: 'Dashboard route' })).toBeInTheDocument()
  })

  it('loads an existing note and saves edits with PATCH', async () => {
    apiMock.get.mockResolvedValue({
      data: { note: { _id: 'note-3', title: 'Original title', content: '<p>Saved text</p>' } },
    })
    apiMock.patch.mockResolvedValue({ data: { note: { _id: 'note-3' } } })

    renderEditor('/notes/note-3/edit')

    const titleInput = await screen.findByRole('textbox', { name: 'Note title' })
    await waitFor(() => expect(titleInput).toHaveValue('Original title'))
    fireEvent.change(titleInput, { target: { value: 'Revised title' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }))

    await waitFor(() => {
      expect(apiMock.patch).toHaveBeenCalledWith('/notes/note-3', {
        title: 'Revised title',
        content: '<p>Saved text</p>',
      })
    })
    expect(await screen.findByRole('heading', { name: 'Dashboard route' })).toBeInTheDocument()
  })

  it('shows a load error and a link back to the notes', async () => {
    apiMock.get.mockRejectedValue({ response: { data: { message: 'This note is unavailable.' } } })

    renderEditor('/notes/missing-note/edit')

    expect(await screen.findByRole('alert')).toHaveTextContent('This note is unavailable.')
    expect(screen.getByRole('link', { name: 'Back to your notes' })).toHaveAttribute('href', '/dashboard')
  })

  it('ignores a successful note load after switching to another note', async () => {
    /** @type {(value: Awaited<ReturnType<typeof api.get>>) => void} */
    let resolveOldLoad = () => {}
    const oldLoad = new Promise((resolve) => { resolveOldLoad = resolve })
    apiMock.get.mockReturnValueOnce(oldLoad).mockResolvedValueOnce({
      data: { note: { _id: 'note-next', title: 'Next note', content: '<p>Current content</p>' } },
    })

    renderEditor('/notes/note-old/edit')
    await waitFor(() => expect(apiMock.get).toHaveBeenCalledWith('/notes/note-old'))
    fireEvent.click(screen.getByRole('link', { name: 'Next note' }))
    expect(await screen.findByRole('textbox', { name: 'Note title' })).toHaveValue('Next note')

    await act(async () => {
      resolveOldLoad({ data: { note: { _id: 'note-old', title: 'Stale note', content: '<p>Stale content</p>' } } })
      await oldLoad
    })
    expect(screen.getByRole('textbox', { name: 'Note title' })).toHaveValue('Next note')
    expect(screen.queryByText('Stale content')).not.toBeInTheDocument()
  })

  it('ignores a rejected note load after switching to another note', async () => {
    /** @type {(reason: unknown) => void} */
    let rejectOldLoad = () => {}
    const oldLoad = new Promise((_resolve, reject) => { rejectOldLoad = reject })
    apiMock.get.mockReturnValueOnce(oldLoad).mockResolvedValueOnce({
      data: { note: { _id: 'note-next', title: 'Next note', content: '<p>Current content</p>' } },
    })

    renderEditor('/notes/note-old/edit')
    await waitFor(() => expect(apiMock.get).toHaveBeenCalledWith('/notes/note-old'))
    fireEvent.click(screen.getByRole('link', { name: 'Next note' }))
    expect(await screen.findByRole('textbox', { name: 'Note title' })).toHaveValue('Next note')

    await act(async () => {
      rejectOldLoad(new Error('stale load failure'))
      await oldLoad.catch(() => {})
    })
    expect(screen.getByRole('textbox', { name: 'Note title' })).toHaveValue('Next note')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('reports save errors and keeps the editor open', async () => {
    apiMock.post.mockRejectedValue({ response: { data: { message: 'Unable to save this note.' } } })

    renderEditor('/notes/new')
    fireEvent.change(screen.getByRole('textbox', { name: 'Note title' }), {
      target: { value: 'A new idea' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Unable to save this note.')
    expect(screen.getByRole('textbox', { name: 'Note title' })).toBeEnabled()
    expect(screen.getByRole('textbox', { name: 'Note content' })).toHaveAttribute('contenteditable', 'true')
  })

  it('rejects blank and overlong titles before calling the save API', () => {
    renderEditor('/notes/new')
    const form = document.getElementById('note-form')
    if (!form) throw new Error('Note editor form was not rendered')

    fireEvent.submit(form)
    expect(screen.getByRole('alert')).toHaveTextContent('Add a title before saving your note.')

    fireEvent.change(screen.getByRole('textbox', { name: 'Note title' }), {
      target: { value: 'x'.repeat(201) },
    })
    fireEvent.submit(form)
    expect(screen.getByRole('alert')).toHaveTextContent('Titles can be up to 200 characters.')
    expect(apiMock.post).not.toHaveBeenCalled()
  })

  it('disables title and editor while a save is pending', async () => {
    /** @type {(value: Awaited<ReturnType<typeof api.post>>) => void} */
    let resolveSave = () => {}
    /** @type {Promise<Awaited<ReturnType<typeof api.post>>>} */
    const saveRequest = new Promise((resolve) => { resolveSave = resolve })
    apiMock.post.mockReturnValue(saveRequest)
    renderEditor('/notes/new')

    const titleInput = screen.getByRole('textbox', { name: 'Note title' })
    const editor = screen.getByRole('textbox', { name: 'Note content' })
    fireEvent.change(titleInput, { target: { value: 'Pending save' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }))

    expect(titleInput).toBeDisabled()
    expect(editor).toHaveAttribute('contenteditable', 'false')
    resolveSave({ data: { note: { _id: 'new-note' } } })
    await act(async () => { await saveRequest })
    expect(await screen.findByRole('heading', { name: 'Dashboard route' })).toBeInTheDocument()
  })

  it('does not navigate after returning to the original history entry while a save is pending', async () => {
    /** @type {(value: Awaited<ReturnType<typeof api.patch>>) => void} */
    let resolveSave = () => {}
    /** @type {Promise<Awaited<ReturnType<typeof api.patch>>>} */
    const saveRequest = new Promise((resolve) => {
      resolveSave = resolve
    })
    apiMock.patch.mockReturnValue(saveRequest)
    apiMock.get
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

  it('does not show a previous note save error on the newly opened note', async () => {
    /** @type {(reason: unknown) => void} */
    let rejectOldSave = () => {}
    /** @type {Promise<Awaited<ReturnType<typeof api.patch>>>} */
    const oldSaveRequest = new Promise((_resolve, reject) => {
      rejectOldSave = reject
    })
    apiMock.get
      .mockResolvedValueOnce({ data: { note: { _id: 'note-original', title: 'Original', content: '<p>Original</p>' } } })
      .mockResolvedValueOnce({ data: { note: { _id: 'note-next', title: 'Next', content: '<p>Next</p>' } } })
    apiMock.patch.mockReturnValue(oldSaveRequest)
    renderEditor('/notes/note-original/edit')

    fireEvent.change(await screen.findByRole('textbox', { name: 'Note title' }), { target: { value: 'Original edit' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }))
    fireEvent.click(screen.getByRole('link', { name: 'Next note' }))
    expect(await screen.findByRole('textbox', { name: 'Note title' })).toHaveValue('Next')

    await act(async () => {
      rejectOldSave({ response: { data: { message: 'Old note save failed.' } } })
      await oldSaveRequest.catch(() => {})
    })

    expect(screen.getByRole('textbox', { name: 'Note title' })).toHaveValue('Next')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('does not let an older save clear the newer note save state', async () => {
    /** @type {(value: Awaited<ReturnType<typeof api.patch>>) => void} */
    let resolveOldSave = () => {}
    /** @type {(value: Awaited<ReturnType<typeof api.patch>>) => void} */
    let resolveNewSave = () => {}
    /** @type {Promise<Awaited<ReturnType<typeof api.patch>>>} */
    const oldSaveRequest = new Promise((resolve) => { resolveOldSave = resolve })
    /** @type {Promise<Awaited<ReturnType<typeof api.patch>>>} */
    const newSaveRequest = new Promise((resolve) => { resolveNewSave = resolve })
    apiMock.get
      .mockResolvedValueOnce({ data: { note: { _id: 'note-original', title: 'Original', content: '<p>Original</p>' } } })
      .mockResolvedValueOnce({ data: { note: { _id: 'note-next', title: 'Next', content: '<p>Next</p>' } } })
    apiMock.patch.mockReturnValueOnce(oldSaveRequest).mockReturnValueOnce(newSaveRequest)
    renderEditor('/notes/note-original/edit')

    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Note title' })).toHaveValue('Original'))
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }))
    fireEvent.click(screen.getByRole('link', { name: 'Next note' }))
    const newTitle = await screen.findByRole('textbox', { name: 'Note title' })
    expect(newTitle).toHaveValue('Next')
    fireEvent.change(newTitle, { target: { value: 'Next edit' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }))
    expect(newTitle).toBeDisabled()

    await act(async () => {
      resolveOldSave({ data: { note: { _id: 'note-original' } } })
      await oldSaveRequest
    })
    expect(screen.getByRole('textbox', { name: 'Note title' })).toBeDisabled()
    expect(screen.getByRole('button', { name: /Saving/ })).toBeDisabled()
    expect(screen.queryByRole('heading', { name: 'Dashboard route' })).not.toBeInTheDocument()

    await act(async () => {
      resolveNewSave({ data: { note: { _id: 'note-next' } } })
      await newSaveRequest
    })
    expect(await screen.findByRole('heading', { name: 'Dashboard route' })).toBeInTheDocument()
  })

  it('resets undo history when switching to another loaded note', async () => {
    apiMock.get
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
    apiMock.get.mockResolvedValue({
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
    apiMock.get.mockResolvedValue({
      data: { note: { _id: 'note-format', title: 'Formatting', content: '<p>Italic selection</p>' } },
    })
    apiMock.patch.mockResolvedValue({ data: { note: { _id: 'note-format' } } })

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

    await waitFor(() => expect(apiMock.patch).toHaveBeenCalledWith('/notes/note-format', {
      title: 'Italic note',
      content: '<p><em>Italic selection</em></p>',
    }))
  })

  it('applies italic formatting to selected text with Ctrl+I', async () => {
    apiMock.get.mockResolvedValue({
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

  /** @type {[string, 'ul' | 'ol', string][]} */
  const listCases = [
    ['Bullet list', 'ul', '<ul><li><p>List item</p></li></ul><p></p>'],
    ['Numbered list', 'ol', '<ol><li><p>List item</p></li></ol><p></p>'],
  ]
  it.each(listCases)(
    'applies %s formatting to selected text and saves the list markup',
    /** @param {string} label @param {'ul' | 'ol'} listTag @param {string} expectedContent */
    async (label, listTag, expectedContent) => {
    apiMock.get.mockResolvedValue({
      data: { note: { _id: 'note-format', title: 'Formatting', content: '<p>List item</p>' } },
    })
    apiMock.patch.mockResolvedValue({ data: { note: { _id: 'note-format' } } })

    renderEditor('/notes/note-format/edit')
    const editor = await screen.findByRole('textbox', { name: 'Note content' })
    await screen.findByText('List item')
    fireEvent.keyDown(editor, { key: 'a', code: 'KeyA', ctrlKey: true })

    fireEvent.mouseDown(screen.getByRole('button', { name: label }))
    fireEvent.click(screen.getByRole('button', { name: label }))

    expect(editor.querySelector(listTag)?.textContent).toBe('List item')
    fireEvent.change(screen.getByRole('textbox', { name: 'Note title' }), { target: { value: 'List note' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }))

    await waitFor(() => expect(apiMock.patch).toHaveBeenCalledWith('/notes/note-format', {
      title: 'List note',
      content: expectedContent,
    }))
    },
  )
})
