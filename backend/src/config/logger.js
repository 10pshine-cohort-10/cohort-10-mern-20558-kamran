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

const logger = pino({
  level: process.env.LOG_LEVEL || (isProduction ? 'info' : 'debug'),
  redact: {
    paths: sensitiveRedactionPaths,
    censor: '[REDACTED]',
  },
})

export default logger
