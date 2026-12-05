import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import pinoHttp from 'pino-http'
import { createPinoHttpOptions } from './config/logger.js'
import authRoutes from './routes/authRoutes.js'
import noteRoutes from './routes/noteRoutes.js'

const app = express()

const defaultFrontendOrigins = ['http://localhost:5173', 'http://127.0.0.1:5173']
const trustedFrontendOrigins = new Set(
  (process.env.FRONTEND_ORIGINS
    ? process.env.FRONTEND_ORIGINS.split(',')
    : defaultFrontendOrigins)
    .map((origin) => origin.trim())
    .filter(Boolean),
)

app.use(helmet())
app.use(cors({
  origin(origin, callback) {
    callback(null, Boolean(origin && trustedFrontendOrigins.has(origin)))
  },
  credentials: false,
}))
app.use(pinoHttp(createPinoHttpOptions()))
app.use(express.json())
app.use('/api/auth', authRoutes)
app.use('/api/notes', noteRoutes)

/**
 * @typedef {Error & {
 *   type?: string,
 *   status?: number,
 *   statusCode?: number,
 * }} RequestError
 * @typedef {import('node:http').IncomingMessage & {
 *   log: import('pino').Logger,
 *   body?: Record<string, unknown>,
 *   params?: Record<string, unknown>,
 *   query?: Record<string, unknown>,
 *   originalUrl?: string,
 *   get: (name: string) => string | undefined,
 * }} LoggedRequest
 * @typedef {import('express').Response} HttpResponse
 * @typedef {import('express').NextFunction} Next
 */

/**
 * Removes request values and credentials from diagnostic text before it is logged.
 * @param {string} text
 * @param {LoggedRequest} req
 * @returns {string}
 */
function protectDiagnosticText(text, req) {
  /** @type {string[]} */
  const values = []
  /** @param {unknown} value */
  const collectValues = (value) => {
    if (value === null || ['string', 'number', 'boolean', 'bigint'].includes(typeof value)) {
      values.push(String(value))
    }
    else if (Array.isArray(value)) value.forEach(collectValues)
    else if (value && typeof value === 'object') Object.values(value).forEach(collectValues)
  }

  collectValues(req.body)
  collectValues(req.params)
  collectValues(req.query)
  const originalUrl = req.originalUrl || ''
  const queryStart = originalUrl.indexOf('?')
  const rawPath = queryStart < 0 ? originalUrl : originalUrl.slice(0, queryStart)
  const rawQuery = queryStart < 0 ? '' : originalUrl.slice(queryStart + 1)
  const collectUrlValue = (rawValue) => {
    values.push(rawValue)
    try {
      values.push(decodeURIComponent(rawValue.replaceAll('+', ' ')))
    } catch {
      // Keep the raw value so malformed or partially encoded secrets are still redacted.
    }
  }

  rawPath.split('/').forEach(collectUrlValue)
  rawQuery.split('&').filter(Boolean).forEach((pair) => {
    const separatorIndex = pair.indexOf('=')
    const rawKey = separatorIndex < 0 ? pair : pair.slice(0, separatorIndex)
    collectUrlValue(rawKey)
    if (separatorIndex >= 0) collectUrlValue(pair.slice(separatorIndex + 1))
  })
  const authorization = req.get('Authorization')
  const cookie = req.get('Cookie')
  values.push(authorization, cookie, process.env.JWT_SECRET)
  if (authorization?.startsWith('Bearer ')) values.push(authorization.slice('Bearer '.length))
  cookie?.split(';').forEach((entry) => {
    const separatorIndex = entry.indexOf('=')
    if (separatorIndex >= 0) values.push(entry.slice(separatorIndex + 1).trim())
  })

  return values
    .filter((value) => typeof value === 'string' && value.length > 0)
    .sort((left, right) => right.length - left.length)
    .reduce((safeText, value) => safeText.replaceAll(value, '[REDACTED]'), text)
}

/**
 * @param {RequestError} error
 * @param {LoggedRequest} req
 * @param {HttpResponse} res
 * @param {Next} next
 * @returns {unknown}
 */
export function globalErrorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error)
  }

  if (error.type === 'entity.too.large') {
    req.log.warn({ status: 413, type: error.type }, 'Request body is too large')
    return res.status(413).json({ message: 'Request body is too large.' })
  }

  if (error.type === 'entity.parse.failed') {
    req.log.warn({ status: 400, type: error.type }, 'Request body contains invalid JSON')
    return res.status(400).json({ message: 'Request body must be valid JSON.' })
  }

  const clientStatus = [error.status, error.statusCode]
    .find((status) => Number.isInteger(status) && status >= 400 && status < 500)
  if (clientStatus) {
    req.log.warn({ status: clientStatus, type: error.type }, 'Request rejected')
    return res.status(clientStatus).json({ message: 'Request could not be processed.' })
  }

  const diagnosticError = new Error(
    protectDiagnosticText(String(error.message || 'Unexpected request error'), req),
  )
  diagnosticError.name = protectDiagnosticText(String(error.name || 'Error'), req)
  if (typeof error.stack === 'string') {
    diagnosticError.stack = protectDiagnosticText(error.stack, req)
  }
  req.log.error({ err: diagnosticError }, 'Unexpected request error')
  return res.status(500).json({ message: 'An unexpected server error occurred.' })
}

app.use(globalErrorHandler)

export default app
