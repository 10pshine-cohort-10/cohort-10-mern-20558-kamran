import { Router } from 'express'
import { currentUser, login, register } from '../controllers/authController.js'
import requireAuth from '../middleware/requireAuth.js'
import { loginRateLimit, registerRateLimit } from '../middleware/authRateLimit.js'

const router = Router()

router.post('/register', registerRateLimit, register)
router.post('/login', loginRateLimit, login)
router.get('/me', requireAuth, currentUser)

export default router
