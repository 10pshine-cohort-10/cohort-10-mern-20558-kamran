
import 'dotenv/config'
import app from './app.js'
import connectDatabase from './config/database.js'
import logger from './config/logger.js'
import mongoose from 'mongoose'

const PORT = process.env.PORT || 5000
/** @type {import('node:http').Server | undefined} */
let server
/** @type {boolean} */
let shuttingDown = false

/**
 * @typedef {'uncaughtException' | 'unhandledRejection' | 'serverError'} FatalEvent
 * @param {Error} error
 * @param {FatalEvent} event
 * @returns {void}
 */
function shutdownForFatalError(error, event) {
  if (shuttingDown) return
  shuttingDown = true

  logger.fatal({ err: error, event }, 'Fatal process error; shutting down')
  process.exitCode = 1

  const shutdownTimeout = setTimeout(() => process.exit(1), 10_000)
  shutdownTimeout.unref()

  const exitAfterFlush = () => logger.flush(() => process.exit(1))
  const finishShutdown = () => {
    void mongoose.disconnect()
      .catch((shutdownError) => logger.error({ err: shutdownError }, 'Database shutdown failed'))
      .finally(exitAfterFlush)
  }

  if (!server) {
    finishShutdown()
    return
  }

  server.close(finishShutdown)
}

process.once('uncaughtException', (error) => shutdownForFatalError(error, 'uncaughtException'))
/** @param {unknown} reason */
process.once('unhandledRejection', (reason) => {
  const error = reason instanceof Error ? reason : new Error('Unhandled promise rejection', { cause: reason })
  shutdownForFatalError(error, 'unhandledRejection')
})

if (!process.env.JWT_SECRET?.trim()) {
  logger.fatal('Configuration error: JWT_SECRET must be set before starting the server.')
  process.exit(1)
}

try {
  await connectDatabase()
  if (!shuttingDown) {
    logger.info('Database connection established')
    server = app.listen(PORT, () => {
      logger.info({ port: PORT }, 'Server listening')
    })

    server.on('error', (error) => {
      shutdownForFatalError(error, 'serverError')
    })
  }
} catch (error) {
  if (!shuttingDown) {
    logger.fatal({ err: error }, 'Failed to start server')
    process.exit(1)
  }
}
