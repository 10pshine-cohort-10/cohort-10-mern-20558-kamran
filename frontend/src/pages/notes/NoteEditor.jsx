import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { EditorContent, useEditor, useEditorState } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import {
  Bold,
  Heading2,
  Heading3,
  Italic,
  List,
  ListOrdered,
  Quote,
  Redo2,
  Save,
  Underline,
  Undo2,
} from 'lucide-react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import NotesLayout from '../../components/notes/NotesLayout.jsx'
import api from '../../services/api.js'

const editorExtensions = [StarterKit]

/**
 * @typedef {{ _id: string, title: string, content: string | null }} Note
 * @typedef {{ data: { note: Note } }} NoteResponse
 * @typedef {object} FormatAction
 * @property {string} label
 * @property {import('react').ComponentType<{ size?: number, strokeWidth?: number, 'aria-hidden'?: boolean }>} icon
 * @property {(editor: import('@tiptap/core').Editor) => boolean} [active]
 * @property {(editor: import('@tiptap/core').Editor) => boolean} [disabled]
 * @property {(editor: import('@tiptap/core').Editor) => boolean} run
 * @typedef {{ active: boolean, disabled: boolean }} FormatActionState
 * @typedef {{ editor: import('@tiptap/core').Editor | null, action: FormatAction, state?: FormatActionState, saving: boolean }} FormatButtonProps
 */

/** @type {FormatAction[][]} */
const formatGroups = [
  [
    { label: 'Bold', icon: Bold, active: (editor) => editor.isActive('bold'), run: (editor) => editor.chain().focus().toggleBold().run() },
    { label: 'Italic', icon: Italic, active: (editor) => editor.isActive('italic'), run: (editor) => editor.chain().focus().toggleItalic().run() },
    { label: 'Underline', icon: Underline, active: (editor) => editor.isActive('underline'), run: (editor) => editor.chain().focus().toggleUnderline().run() },
  ],
  [
    { label: 'Heading 2', icon: Heading2, active: (editor) => editor.isActive('heading', { level: 2 }), run: (editor) => editor.chain().focus().toggleHeading({ level: 2 }).run() },
    { label: 'Heading 3', icon: Heading3, active: (editor) => editor.isActive('heading', { level: 3 }), run: (editor) => editor.chain().focus().toggleHeading({ level: 3 }).run() },
    { label: 'Bullet list', icon: List, active: (editor) => editor.isActive('bulletList'), run: (editor) => editor.chain().focus().toggleBulletList().run() },
    { label: 'Numbered list', icon: ListOrdered, active: (editor) => editor.isActive('orderedList'), run: (editor) => editor.chain().focus().toggleOrderedList().run() },
    { label: 'Blockquote', icon: Quote, active: (editor) => editor.isActive('blockquote'), run: (editor) => editor.chain().focus().toggleBlockquote().run() },
  ],
  [
    { label: 'Undo', icon: Undo2, disabled: (editor) => !editor.can().undo(), run: (editor) => editor.chain().focus().undo().run() },
    { label: 'Redo', icon: Redo2, disabled: (editor) => !editor.can().redo(), run: (editor) => editor.chain().focus().redo().run() },
  ],
]

/** @param {FormatButtonProps} props */
function FormatButton({ editor, action, state, saving }) {
  const Icon = action.icon

  return (
    <button
      type="button"
      aria-label={action.label}
      {...(action.active ? { 'aria-pressed': Boolean(state?.active) } : {})}
      title={action.label}
      disabled={!editor || saving || Boolean(state?.disabled)}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => action.run(editor)}
    >
      <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
    </button>
  )
}

export default function NoteEditor() {
  const { id } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const isNewNote = !id
  const [title, setTitle] = useState('')
  const [loading, setLoading] = useState(Boolean(id))
  const [loadedNoteId, setLoadedNoteId] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  /** @type {[Note | null, import('react').Dispatch<import('react').SetStateAction<Note | null>>]} */
  const [note, setNote] = useState(null)
  const mountedRef = useRef(false)
  const saveGenerationRef = useRef(0)

  useLayoutEffect(() => {
    saveGenerationRef.current += 1
  }, [location.key])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const editor = useEditor({
    extensions: editorExtensions,
    content: note?.content || '',
    immediatelyRender: false,
    editorProps: {
      attributes: {
        'aria-label': 'Note content',
        'aria-multiline': 'true',
        class: 'note-editor-content',
      },
    },
  }, [id, note?._id])

  const editorFormattingState = useEditorState({
    editor,
    selector: ({ editor: currentEditor }) => currentEditor
      ? formatGroups.flat().map((action) => ({
        label: action.label,
        active: Boolean(action.active?.(currentEditor)),
        disabled: Boolean(action.disabled?.(currentEditor)),
      }))
      : [],
  })
  const formattingStateByLabel = new Map((editorFormattingState || []).map((state) => [state.label, state]))

  useEffect(() => {
    editor?.setEditable(!saving)
  }, [editor, saving])

  useEffect(() => {
    if (!id) return undefined

    let active = true

    async function loadNote() {
      try {
        /** @type {NoteResponse} */
        const { data } = await api.get(`/notes/${id}`)
        if (!active) return
        setNote(data.note)
        setTitle(data.note.title)
        setError('')
        setLoadedNoteId(id)
      } catch (requestError) {
        if (active) {
          setNote(null)
          setError(requestError.response?.data?.message || 'This note could not be loaded. Please try again.')
          setLoadedNoteId(id)
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    void loadNote()

    return () => {
      active = false
    }
  }, [id])

  const loadingNote = Boolean(id && (loading || loadedNoteId !== id))

  /** @param {import('react').FormEvent<HTMLFormElement>} event @returns {Promise<void>} */
  async function handleSave(event) {
    event.preventDefault()
    setError('')

    const cleanTitle = title.trim()
    if (!cleanTitle) {
      setError('Add a title before saving your note.')
      return
    }

    if (cleanTitle.length > 200) {
      setError('Titles can be up to 200 characters.')
      return
    }

    setSaving(true)
    editor?.setEditable(false)
    const content = editor?.getHTML() || ''
    const saveGeneration = saveGenerationRef.current

    try {
      if (isNewNote) {
        await api.post('/notes', { title: cleanTitle, content })
      } else {
        await api.patch(`/notes/${id}`, { title: cleanTitle, content })
      }

      if (!mountedRef.current || saveGenerationRef.current !== saveGeneration) return
      navigate('/dashboard', {
        replace: true,
        state: { notice: isNewNote ? 'Note saved.' : 'Changes saved.' },
      })
    } catch (requestError) {
      if (mountedRef.current) {
        setError(requestError.response?.data?.message || 'Your note could not be saved. Please try again.')
      }
    } finally {
      if (mountedRef.current) setSaving(false)
    }
  }

  return (
    <NotesLayout>
      <main className="notes-main editor-main">
        <header className="editor-header">
          <div>
            <p className="section-eyebrow">{isNewNote ? 'NEW NOTE' : 'EDIT NOTE'}</p>
            <h1>{isNewNote ? 'A new page' : 'Your writing space'}</h1>
          </div>
          <div className="editor-header-actions">
            <Link className="button button-quiet" to="/dashboard">Cancel</Link>
            <button className="button button-primary" type="submit" form="note-form" disabled={saving || loadingNote}>
              <Save size={17} strokeWidth={1.8} aria-hidden="true" />
              <span>{saving ? 'Saving…' : 'Save note'}</span>
            </button>
          </div>
        </header>

        {error && <p className="notes-message editor-error" role="alert">{error}</p>}

        {loadingNote ? (
          <p className="notes-status editor-loading" role="status">Opening your note…</p>
        ) : error && !isNewNote && !note ? (
          <div className="editor-load-error">
            <Link className="text-button" to="/dashboard">Back to your notes</Link>
          </div>
        ) : (
          <form className="note-editor-form" id="note-form" onSubmit={handleSave}>
            <label className="sr-only" htmlFor="note-title">Note title</label>
            <input
              className="note-title-input"
              id="note-title"
              name="title"
              type="text"
              value={title}
              disabled={saving}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Untitled note"
              maxLength={200}
              autoComplete="off"
              required
            />

            <div className="editor-toolbar" role="toolbar" aria-label="Text formatting">
              {formatGroups.map((group, groupIndex) => (
                <Fragment key={group[0].label}>
                  {groupIndex > 0 && <span className="toolbar-divider" aria-hidden="true" />}
                  <div className="toolbar-group">
                    {group.map((action) => (
                      <FormatButton
                        key={action.label}
                        editor={editor}
                        action={action}
                        state={formattingStateByLabel.get(action.label)}
                        saving={saving}
                      />
                    ))}
                  </div>
                </Fragment>
              ))}
            </div>

            <div className="editor-paper">
              <EditorContent editor={editor} />
            </div>
          </form>
        )}
      </main>
    </NotesLayout>
  )
}
