import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import pinoHttp from 'pino-http'
import { createPinoHttpOptions } from './config/logger.js'
import authRoutes from './routes/authRoutes.js'
import noteRoutes from './routes/noteRoutes.js'

const app = express()

app.use(helmet())
app.use(cors())
app.use(pinoHttp(createPinoHttpOptions()))
app.use(express.json())
app.use('/api/auth', authRoutes)
app.use('/api/notes', noteRoutes)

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

  return res.status(500).json({ message: 'An unexpected server error occurred.' })
}

app.use(globalErrorHandler)

export default app
