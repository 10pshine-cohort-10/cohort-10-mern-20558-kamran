import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import User, { isPasswordWithinBcryptLimit } from '../models/User.js'

/** @typedef {{ id: string, name: string, email: string }} SafeUser */
/** @typedef {import('mongoose').HydratedDocument<{ name: string, email: string, password: string }>} UserDocument */
/** @typedef {{ message: string, user: SafeUser }} RegisterResponse */
/** @typedef {{ token: string, user: SafeUser }} LoginResponse */
/** @typedef {{ user: SafeUser }} CurrentUserResponse */

/** @param {UserDocument} user @returns {SafeUser} */
function safeUser(user) {
  return { id: user.id, name: user.name, email: user.email }
}

function createToken(user) {
  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET is required')
  }

  return jwt.sign({ sub: user.id }, process.env.JWT_SECRET, { expiresIn: '1h' })
}

/** @param {unknown} error */
function validationMessage(error) {
  if (!error || typeof error !== 'object' || !('errors' in error)) {
    return 'Please check your details.'
  }

  const errors = error.errors
  if (!errors || typeof errors !== 'object') return 'Please check your details.'

  const firstError = Object.values(errors)[0]
  if (firstError && typeof firstError === 'object' && 'message' in firstError && typeof firstError.message === 'string') {
    return firstError.message
  }

  return 'Please check your details.'
}

/** @param {import('express').Request<{}, RegisterResponse, { name?: unknown, email?: unknown, password?: unknown }>} req @param {import('express').Response<RegisterResponse | { message: string }>} res @param {import('express').NextFunction} next */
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
    const caughtError = /** @type {unknown} */ (error)
    if (caughtError && typeof caughtError === 'object' && 'code' in caughtError && caughtError.code === 11000) {
      return res.status(409).json({ message: 'An account with this email already exists.' })
    }
    if (caughtError instanceof Error && caughtError.name === 'ValidationError') {
      return res.status(400).json({ message: validationMessage(caughtError) })
    }
    return next(caughtError)
  }
}

/** @param {import('express').Request<{}, LoginResponse, { email?: unknown, password?: unknown }>} req @param {import('express').Response<LoginResponse | { message: string }>} res @param {import('express').NextFunction} next */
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
    return next(/** @type {unknown} */ (error))
  }
}

/** @param {import('express').Request & { user: SafeUser }} req @param {import('express').Response<CurrentUserResponse>} res */
export function currentUser(req, res) {
  return res.json({ user: req.user })
}
