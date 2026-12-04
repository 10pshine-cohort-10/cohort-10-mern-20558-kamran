import pino from 'pino'

const isProduction = process.env.NODE_ENV === 'production'

export const sensitiveRedactionPaths = [
  'password',
  'user.password',
  'req.body.password',
  'token',
  'accessToken',
  'refreshToken',
  'authorization',
  'secret',
  'JWT_SECRET',
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers.set-cookie',
  'user.token',
  'user.accessToken',
  'user.refreshToken',
  'user.secret',
]

const baseLoggerOptions = {
  level: process.env.LOG_LEVEL || (isProduction ? 'info' : 'debug'),
  redact: {
    paths: sensitiveRedactionPaths,
    censor: '[REDACTED]',
  },
}

export function createLogger(options = {}, destination) {
  const redact = options.redact || baseLoggerOptions.redact
  return pino({
    ...baseLoggerOptions,
    ...options,
    redact: { ...redact, paths: redact.paths || sensitiveRedactionPaths },
  }, destination)
}

const logger = createLogger()

export function createPinoHttpOptions(loggerInstance = logger) {
  return {
    logger: loggerInstance,
    customLogLevel(_req, res) {
      if (res.statusCode >= 500) return 'error'
      if (res.statusCode >= 400) return 'warn'
      return 'info'
    },
    customProps(req) {
      return {
        route: req.route?.path,
        baseUrl: req.baseUrl,
      }
    },
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          route: req.raw?.route?.path,
          baseUrl: req.raw?.baseUrl,
        }
      },
      err() {
        return { type: 'Error' }
      },
    },
  }
}

export default logger
