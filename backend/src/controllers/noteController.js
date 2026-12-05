import mongoose from 'mongoose'
import Note from '../models/Note.js'

const sendValidationError = (error, res, next) => {
  if (error.name === 'ValidationError' || error.name === 'CastError') {
    return res.status(400).json({ message: error.message })
  }

  return next(error)
}

const isValidNoteId = (id) => mongoose.isValidObjectId(id)

export const createNote = async (req, res, next) => {
  try {
    const { title, content } = req.body ?? {}
    const note = await Note.create({
      title,
      content,
      user: req.user.id,
    })

    return res.status(201).json({ note })
  } catch (error) {
    return sendValidationError(error, res, next)
  }
}

export const getNotes = async (req, res, next) => {
  try {
    const notes = await Note.find({ user: req.user.id }).sort({ updatedAt: -1 })
    return res.status(200).json({ notes })
  } catch (error) {
    return next(error)
  }
}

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

export const updateNote = async (req, res, next) => {
  if (!isValidNoteId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid note ID.' })
  }

  const body = req.body ?? {}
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
