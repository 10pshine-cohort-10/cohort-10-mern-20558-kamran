import { useEffect, useMemo, useState } from 'react'
import { FilePlus2, Search, Trash2 } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import DeleteNoteDialog from '../../components/notes/DeleteNoteDialog.jsx'
import NotesLayout from '../../components/notes/NotesLayout.jsx'
import api from '../../services/api.js'

/**
 * @typedef {{ _id: string, title: string, content: string | null, updatedAt: string }} Note
 * @typedef {{ data: { notes: Note[] } }} NotesResponse
 */

/** @param {string | null | undefined} [content] @returns {string} */
function getContentPreview(content = '') {
  const parsed = new DOMParser().parseFromString(content || '', 'text/html')
  return (parsed.body.textContent || '').replace(/\s+/g, ' ').trim()
}

/** @param {string} value @returns {string} */
function formatUpdatedDate(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''

  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric',
  }).format(date)
}

export default function Dashboard() {
  const location = useLocation()
  /** @type {[Note[] | null, import('react').Dispatch<import('react').SetStateAction<Note[] | null>>]} */
  const [notes, setNotes] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [deleteError, setDeleteError] = useState('')
  const [query, setQuery] = useState('')
  /** @type {[Note | null, import('react').Dispatch<import('react').SetStateAction<Note | null>>]} */
  const [noteToDelete, setNoteToDelete] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [notice, setNotice] = useState(location.state?.notice || '')
  const [reloadCount, setReloadCount] = useState(0)

  useEffect(() => {
    let active = true

    async function loadNotes() {
      setLoading(true)
      setError('')

      try {
        /** @type {NotesResponse} */
        const { data } = await api.get('/notes')
        if (active) setNotes(data.notes)
      } catch (requestError) {
        if (active) {
          setError(requestError.response?.data?.message || 'Your notes could not be loaded. Please try again.')
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    void loadNotes()
    return () => {
      active = false
    }
  }, [reloadCount])

  const filteredNotes = useMemo(() => {
    if (!notes) return []
    const search = query.trim().toLocaleLowerCase()
    if (!search) return notes

    return notes.filter((note) => (
      note.title.toLocaleLowerCase().includes(search)
      || getContentPreview(note.content).toLocaleLowerCase().includes(search)
    ))
  }, [notes, query])

  /** @returns {Promise<void>} */
  async function handleDelete() {
    if (!noteToDelete) return

    setDeleting(true)
    setDeleteError('')
    try {
      await api.delete(`/notes/${noteToDelete._id}`)
      setNotes((currentNotes) => currentNotes.filter((note) => note._id !== noteToDelete._id))
      setNotice('Note deleted.')
      setDeleteError('')
      setNoteToDelete(null)
    } catch (requestError) {
      if (requestError.response?.status === 404) {
        setNotes((currentNotes) => currentNotes.filter((note) => note._id !== noteToDelete._id))
        setNotice('Note deleted.')
        setDeleteError('')
        setNoteToDelete(null)
        return
      }

      setDeleteError(requestError.response?.data?.message || 'This note could not be deleted. Please try again.')
      setNoteToDelete(null)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <NotesLayout>
      <main className="notes-main">
        <header className="notes-page-header">
          <div>
            <p className="section-eyebrow">YOUR WORKSPACE</p>
            <h1>Your notes</h1>
            <p className="page-description">A clear place for everything on your mind.</p>
          </div>
          <Link className="button button-primary create-note-button" to="/notes/new">
            <FilePlus2 size={18} strokeWidth={1.8} aria-hidden="true" />
            <span>New note</span>
          </Link>
        </header>

        {notice && (
          <p className="inline-notice" role="status">
            {notice}
            <button type="button" onClick={() => setNotice('')} aria-label="Dismiss message">×</button>
          </p>
        )}

        <section className="notes-section" aria-labelledby="notes-heading">
          <div className="notes-section-heading">
            <div>
              <h2 id="notes-heading">All notes</h2>
              {!loading && !error && <span className="notes-count">{notes.length} {notes.length === 1 ? 'note' : 'notes'}</span>}
            </div>
            {notes?.length > 0 && (
              <label className="notes-search">
                <Search size={17} strokeWidth={1.8} aria-hidden="true" />
                <span className="sr-only">Search notes</span>
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search your notes"
                  aria-label="Search notes"
                />
                {query && <span className="search-shortcut" aria-hidden="true">ESC</span>}
              </label>
            )}
          </div>

          {loading && <p className="notes-status" role="status">Loading your notes…</p>}

          {!loading && deleteError && <p className="notes-message" role="alert">{deleteError}</p>}

          {!loading && error && (
            <div className="notes-message" role="alert">
              <p>{error}</p>
              <button className="text-button" type="button" onClick={() => setReloadCount((count) => count + 1)}>
                Try again
              </button>
            </div>
          )}

          {!loading && !error && notes.length === 0 && (
            <div className="empty-state">
              <div className="empty-state-mark" aria-hidden="true"><FilePlus2 size={25} strokeWidth={1.5} /></div>
              <p className="section-eyebrow">A FRESH PAGE</p>
              <h3>Start with a thought.</h3>
              <p>Your notes, plans, and little reminders can all begin here.</p>
              <Link className="button button-primary" to="/notes/new">Create your first note</Link>
            </div>
          )}

          {!loading && !error && notes.length > 0 && filteredNotes.length === 0 && (
            <div className="empty-search">
              <p>No notes match “{query}”.</p>
              <button className="text-button" type="button" onClick={() => setQuery('')}>Clear search</button>
            </div>
          )}

          {!loading && !error && filteredNotes.length > 0 && (
            <div className="notes-list" aria-label="Your notes">
              {filteredNotes.map((note) => {
                const preview = getContentPreview(note.content)
                const updatedDate = formatUpdatedDate(note.updatedAt)

                return (
                  <article className="note-row" key={note._id}>
                    <Link className="note-row-main" to={`/notes/${note._id}/edit`}>
                      <span className="note-row-title">{note.title}</span>
                      <span className="note-row-preview">{preview || 'No additional details'}</span>
                    </Link>
                    <div className="note-row-meta">
                      {updatedDate && <time dateTime={note.updatedAt}>Updated {updatedDate}</time>}
                      <Link className="mobile-edit-link" to={`/notes/${note._id}/edit`}>Open</Link>
                      <button
                        className="note-delete-button"
                        type="button"
                        onClick={() => { setDeleteError(''); setNoteToDelete(note) }}
                        aria-label={`Delete ${note.title}`}
                      >
                        <Trash2 size={17} strokeWidth={1.8} aria-hidden="true" />
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </section>
      </main>

      <DeleteNoteDialog
        note={noteToDelete}
        deleting={deleting}
        onCancel={() => setNoteToDelete(null)}
        onConfirm={handleDelete}
      />
    </NotesLayout>
  )
}
