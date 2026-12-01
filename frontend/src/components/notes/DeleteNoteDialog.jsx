import { useEffect, useRef } from 'react'
import { AlertTriangle } from 'lucide-react'

export default function DeleteNoteDialog({ note, deleting, onCancel, onConfirm }) {
  const dialogRef = useRef(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    if (note && !dialog.open) dialog.showModal()
    if (!note && dialog.open) dialog.close()
  }, [note])

  if (!note) return null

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
