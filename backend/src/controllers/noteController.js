import mongoose from 'mongoose'
import Note from '../models/Note.js'

/** @typedef {{ id: string, name?: string, email?: string }} AuthenticatedUser */
/** @typedef {{ message: string }} MessageResponse */
/** @typedef {NonNullable<Awaited<ReturnType<typeof Note.findOne>>>} NoteRecord */
/** @typedef {{ note: NoteRecord }} NoteResponse */
/** @typedef {{ notes: NonNullable<Awaited<ReturnType<typeof Note.find>>> }} NotesResponse */
/** @typedef {import('express').NextFunction} Next */
/** @typedef {{ title?: string, content?: string | null }} CreateNoteRequestBody */
/** @typedef {{ title?: string, content?: string, user: string }} NotePayload */
/** @typedef {{ title?: string, content?: string }} NoteUpdatePayload */
/** @typedef {{ title?: string, content?: string | null }} UpdateNoteRequestBody */
/** @typedef {{ id: string }} NoteRouteParams */
/** @typedef {import('qs').ParsedQs} NoteQuery */
/** @typedef {import('express').Request<import('express-serve-static-core').ParamsDictionary, NoteResponse | MessageResponse, CreateNoteRequestBody, NoteQuery> & { user: AuthenticatedUser }} CreateNoteRequest */
/** @typedef {import('express').Request<import('express-serve-static-core').ParamsDictionary, NotesResponse | MessageResponse, unknown, NoteQuery> & { user: AuthenticatedUser }} GetNotesRequest */
/** @typedef {import('express').Request<NoteRouteParams, NoteResponse | MessageResponse, unknown, NoteQuery> & { user: AuthenticatedUser }} NoteIdRequest */
/** @typedef {import('express').Request<NoteRouteParams, NoteResponse | MessageResponse, UpdateNoteRequestBody, NoteQuery> & { user: AuthenticatedUser }} UpdateNoteRequest */
/** @typedef {import('express').Request<NoteRouteParams, MessageResponse, unknown, NoteQuery> & { user: AuthenticatedUser }} DeleteNoteRequest */

/**
 * @param {unknown} error
 * @template ResponseBody
 * @param {import('express').Response<ResponseBody | MessageResponse>} res
 * @param {Next} next
 * @returns {unknown}
 */
const sendValidationError = (error, res, next) => {
  if (error instanceof Error && (error.name === 'ValidationError' || error.name === 'CastError')) {
    return res.status(400).json({ message: error.message })
  }

  return next(error)
}

/** @param {string} id @returns {boolean} */
const isValidNoteId = (id) => mongoose.isValidObjectId(id)

/** @type {(req: CreateNoteRequest, res: import('express').Response<NoteResponse | MessageResponse>, next: Next) => Promise<unknown>} */
export const createNote = async (req, res, next) => {
  try {
    const { title, content } = req.body ?? {}
    /** @type {NotePayload} */
    const payload = {
      title,
      content: content ?? '',
      user: req.user.id,
    }
    const note = await Note.create(payload)

    return res.status(201).json({ note })
  } catch (/** @type {unknown} */ error) {
    return sendValidationError(error, res, next)
  }
}

/** @type {(req: GetNotesRequest, res: import('express').Response<NotesResponse | MessageResponse>, next: Next) => Promise<unknown>} */
export const getNotes = async (req, res, next) => {
  try {
    const notes = await Note.find({ user: req.user.id }).sort({ updatedAt: -1 })
    return res.status(200).json({ notes })
  } catch (/** @type {unknown} */ error) {
    return next(error)
  }
}

/** @type {(req: NoteIdRequest, res: import('express').Response<NoteResponse | MessageResponse>, next: Next) => Promise<unknown>} */
export const getNote = async (req, res, next) => {
  if (!isValidNoteId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid note ID.' })
  }

  try {
    const note = await Note.findOne({
      _id: req.params.id,
      user: req.user.id,
    })

    if (!note) {
      return res.status(404).json({ message: 'Note not found.' })
    }

    return res.status(200).json({ note })
  } catch (/** @type {unknown} */ error) {
    return sendValidationError(error, res, next)
  }
}

/** @type {(req: UpdateNoteRequest, res: import('express').Response<NoteResponse | MessageResponse>, next: Next) => Promise<unknown>} */
export const updateNote = async (req, res, next) => {
  if (!isValidNoteId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid note ID.' })
  }

  const body = req.body ?? {}
  /** @type {NoteUpdatePayload} */
  const updates = {}
  if (Object.hasOwn(body, 'title')) updates.title = body.title
  if (Object.hasOwn(body, 'content')) updates.content = body.content ?? ''

  if (Object.keys(updates).length === 0) {
    return res.status(400).json({ message: 'Provide a title or content to update.' })
  }

  try {
    const note = await Note.findOneAndUpdate(
      { _id: req.params.id, user: req.user.id },
      updates,
      { returnDocument: 'after', runValidators: true },
    )

    if (!note) {
      return res.status(404).json({ message: 'Note not found.' })
    }

    return res.status(200).json({ note })
  } catch (/** @type {unknown} */ error) {
    return sendValidationError(error, res, next)
  }
}

/** @type {(req: DeleteNoteRequest, res: import('express').Response<MessageResponse>, next: Next) => Promise<unknown>} */
export const deleteNote = async (req, res, next) => {
  if (!isValidNoteId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid note ID.' })
  }

  try {
    const note = await Note.findOneAndDelete({
      _id: req.params.id,
      user: req.user.id,
    })

    if (!note) {
      return res.status(404).json({ message: 'Note not found.' })
    }

    return res.status(200).json({ message: 'Note deleted successfully.' })
  } catch (error) {
    return sendValidationError(error, res, next)
  }
}
