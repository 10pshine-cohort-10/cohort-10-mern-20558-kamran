import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import pinoHttp from 'pino-http'
import logger from './config/logger.js'
import authRoutes from './routes/authRoutes.js'
import noteRoutes from './routes/noteRoutes.js'

const app = express()

app.use(helmet())
app.use(cors())
app.use(pinoHttp({
  logger,
  customLogLevel(_req, res) {
    if (res.statusCode >= 500) return 'error'
    if (res.statusCode >= 400) return 'warn'
    return 'info'
  },
  serializers: {
    req(req) {
      return {
        method: req.method,
        route: req.route?.path,
        baseUrl: req.baseUrl,
      }
    },
  },
}))
app.use(express.json())
app.use('/api/auth', authRoutes)
app.use('/api/notes', noteRoutes)

export function globalErrorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error)
  }

  if (error.type === 'entity.too.large') {
    req.log.warn({ err: error }, 'Request body is too large')
    return res.status(413).json({ message: 'Request body is too large.' })
  }

  if (error.type === 'entity.parse.failed') {
    req.log.warn({ err: error }, 'Request body contains invalid JSON')
    return res.status(400).json({ message: 'Request body must be valid JSON.' })
  }

  res.err = error
  return res.status(500).json({ message: 'An unexpected server error occurred.' })
}

app.use(globalErrorHandler)

export default app
