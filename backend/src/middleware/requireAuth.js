import jwt from 'jsonwebtoken'
import User from '../models/User.js'

export default async function requireAuth(req, res, next) {
  const authorization = req.get('Authorization')
  if (!authorization?.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Authentication is required.' })
  }

  try {
    if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is required')
    const payload = jwt.verify(authorization.slice(7), process.env.JWT_SECRET)
    const user = await User.findById(payload.sub)
    if (!user) return res.status(401).json({ message: 'Session is no longer valid.' })
    req.user = { id: user.id, name: user.name, email: user.email }
    return next()
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Session is invalid or expired.' })
    }
    return next(error)
  }
}
