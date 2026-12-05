import mongoose from 'mongoose'
import Note from '../models/Note.js'

/** @typedef {import('express').Request & { user: { id: string, name?: string, email?: string } }} AuthenticatedRequest */
/** @typedef {import('express').Response} HttpResponse */
/** @typedef {import('express').NextFunction} Next */
/** @typedef {{ title?: unknown, content?: unknown }} NoteRequestBody */
/** @typedef {{ title: unknown, content: unknown, user: string }} NotePayload */
/** @typedef {Partial<Pick<NotePayload, 'title' | 'content'>>} NoteUpdatePayload */

/**
 * @param {Error & { name?: string }} error
 * @param {HttpResponse} res
 * @param {Next} next
 * @returns {unknown}
 */
const sendValidationError = (error, res, next) => {
  if (error.name === 'ValidationError' || error.name === 'CastError') {
    return res.status(400).json({ message: error.message })
  }

  return next(error)
}

/** @param {string} id @returns {boolean} */
const isValidNoteId = (id) => mongoose.isValidObjectId(id)

/** @type {(req: AuthenticatedRequest & { body?: NoteRequestBody }, res: HttpResponse, next: Next) => Promise<unknown>} */
export const createNote = async (req, res, next) => {
  try {
    const { title, content } = req.body ?? {}
    /** @type {NotePayload} */
    const payload = {
      title,
      content,
      user: req.user.id,
    }
    const note = await Note.create(payload)

    return res.status(201).json({ note })
  } catch (error) {
    return sendValidationError(error, res, next)
  }
}

/** @type {(req: AuthenticatedRequest, res: HttpResponse, next: Next) => Promise<unknown>} */
export const getNotes = async (req, res, next) => {
  try {
    const notes = await Note.find({ user: req.user.id }).sort({ updatedAt: -1 })
    return res.status(200).json({ notes })
  } catch (error) {
    return next(error)
  }
}

/** @type {(req: AuthenticatedRequest & { params: { id: string } }, res: HttpResponse, next: Next) => Promise<unknown>} */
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
  } catch (error) {
    return sendValidationError(error, res, next)
  }
}

/** @type {(req: AuthenticatedRequest & { params: { id: string }, body?: NoteUpdatePayload }, res: HttpResponse, next: Next) => Promise<unknown>} */
export const updateNote = async (req, res, next) => {
  if (!isValidNoteId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid note ID.' })
  }

  const body = req.body ?? {}
  /** @type {NoteUpdatePayload} */
  const updates = {}
  if (Object.hasOwn(body, 'title')) updates.title = body.title
  if (Object.hasOwn(body, 'content')) updates.content = body.content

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
  } catch (error) {
    return sendValidationError(error, res, next)
  }
}

/** @type {(req: AuthenticatedRequest & { params: { id: string } }, res: HttpResponse, next: Next) => Promise<unknown>} */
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
