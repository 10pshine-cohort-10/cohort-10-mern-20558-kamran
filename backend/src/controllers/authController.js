import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import User, { isPasswordWithinBcryptLimit } from '../models/User.js'

function safeUser(user) {
  return { id: user.id, name: user.name, email: user.email }
}

function createToken(user) {
  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET is required')
  }

  return jwt.sign({ sub: user.id }, process.env.JWT_SECRET, { expiresIn: '1h' })
}

function validationMessage(error) {
  return Object.values(error.errors || {})[0]?.message || 'Please check your details.'
}

export async function register(req, res, next) {
  const { name, email, password } = req.body || {}
  if (typeof name !== 'string' || typeof email !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ message: 'Name, email, and password are required.' })
  }

  try {
    const normalizedEmail = email.trim().toLowerCase()
    if (await User.exists({ email: normalizedEmail })) {
      return res.status(409).json({ message: 'An account with this email already exists.' })
    }

    const user = await User.create({ name: name.trim(), email: normalizedEmail, password })
    return res.status(201).json({ message: 'Account created. Please log in.', user: safeUser(user) })
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'An account with this email already exists.' })
    }
    if (error.name === 'ValidationError') {
      return res.status(400).json({ message: validationMessage(error) })
    }
    return next(error)
  }
}

export async function login(req, res, next) {
  const { email, password } = req.body || {}
  if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
    return res.status(400).json({ message: 'Email and password are required.' })
  }
  if (!isPasswordWithinBcryptLimit(password)) {
    return res.status(401).json({ message: 'Email or password is incorrect.' })
  }

  try {
    const user = await User.findOne({ email: email.trim().toLowerCase() }).select('+password')
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ message: 'Email or password is incorrect.' })
    }

    return res.json({ token: createToken(user), user: safeUser(user) })
  } catch (error) {
    return next(error)
  }
}

export function currentUser(req, res) {
  return res.json({ user: req.user })
}
