import { useEffect, useRef } from 'react'
import { AlertTriangle } from 'lucide-react'

/** @typedef {{ _id: string, title: string }} DeletableNote */
/**
 * @typedef {object} DeleteNoteDialogProps
 * @property {DeletableNote | null} note
 * @property {boolean} deleting
 * @property {() => void} onCancel
 * @property {() => void | Promise<void>} onConfirm
 */

/** @param {DeleteNoteDialogProps} props */
export default function DeleteNoteDialog({ note, deleting, onCancel, onConfirm }) {
  const dialogRef = useRef(/** @type {HTMLDialogElement | null} */ (null))
  const previouslyFocusedRef = useRef(/** @type {HTMLElement | null} */ (null))

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    if (!dialog.open) {
      previouslyFocusedRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
      dialog.showModal()
    }

    return () => {
      if (dialog.open) dialog.close()

      const previouslyFocused = previouslyFocusedRef.current
      const fallback = /** @type {HTMLElement | null} */ (document.querySelector('input[type="search"]'))
        || /** @type {HTMLElement | null} */ (document.querySelector('.create-note-button'))
      const focusTarget = previouslyFocused?.isConnected ? previouslyFocused : fallback
      if (focusTarget?.isConnected) focusTarget.focus()
      previouslyFocusedRef.current = null
    }
  }, [note])

  if (!note) return null

  /** @param {import('react').SyntheticEvent<HTMLDialogElement, Event>} event */
  function handleCancel(event) {
    event.preventDefault()
    if (!deleting) onCancel()
  }

  return (
    <dialog
      className="delete-dialog"
      ref={dialogRef}
      aria-labelledby="delete-dialog-title"
      aria-describedby="delete-dialog-description"
      onCancel={handleCancel}
    >
      <div className="dialog-icon" aria-hidden="true">
        <AlertTriangle size={20} strokeWidth={1.8} />
      </div>
      <p className="section-eyebrow">REMOVE NOTE</p>
      <h2 id="delete-dialog-title">Delete this note?</h2>
      <p id="delete-dialog-description" className="dialog-description">
        “{note.title}” will be permanently deleted. This action cannot be undone.
      </p>
      <div className="dialog-actions">
        <button className="button button-quiet" type="button" onClick={onCancel} disabled={deleting} autoFocus>
          Keep note
        </button>
        <button className="button button-danger" type="button" onClick={onConfirm} disabled={deleting}>
          {deleting ? 'Deleting…' : 'Delete note'}
        </button>
      </div>
    </dialog>
  )
}
