import { Router } from 'express'
import {
  createNote,
  deleteNote,
  getNote,
  getNotes,
  updateNote,
} from '../controllers/noteController.js'
import requireAuth from '../middleware/requireAuth.js'

const router = Router()

router.use(requireAuth)

router.post('/', createNote)
router.get('/', getNotes)
router.get('/:id', getNote)
router.patch('/:id', updateNote)
router.delete('/:id', deleteNote)

export default router
