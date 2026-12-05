import pino from 'pino'

/** @type {boolean} */
const isProduction = process.env.NODE_ENV === 'production'

/** @type {string[]} */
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

/** @typedef {import('pino').LoggerOptions} LoggerOptions */
/** @typedef {import('pino').DestinationStream} LoggerDestination */
/** @typedef {import('pino').Logger} AppLogger */
/** @typedef {import('pino-http').Options<HttpLogRequest>} PinoHttpOptions */
/** @typedef {import('http').IncomingMessage & { id?: import('pino-http').ReqId, route?: { path: string }, baseUrl?: string, raw?: { route?: { path: string }, baseUrl?: string } }} HttpLogRequest */
/** @typedef {(req: HttpLogRequest, res: import('http').ServerResponse) => import('pino').LevelWithSilent} LogLevelCallback */
/** @typedef {(req: HttpLogRequest) => Record<string, unknown>} HttpPropsCallback */

/** @type {import('pino').redactOptions} */
const defaultRedactOptions = {
  paths: sensitiveRedactionPaths,
  censor: '[REDACTED]',
}

/** @type {LoggerOptions} */
const baseLoggerOptions = {
  level: process.env.LOG_LEVEL || (isProduction ? 'info' : 'debug'),
  redact: defaultRedactOptions,
}

/**
 * Build a Pino logger with the application's default redaction policy.
 * @param {LoggerOptions} [options]
 * @param {LoggerDestination} [destination]
 * @returns {AppLogger}
 */
export function createLogger(options = {}, destination) {
  const configuredRedact = options.redact
  const configuredPaths = Array.isArray(configuredRedact)
    ? configuredRedact
    : configuredRedact?.paths || []
  const redact = !configuredRedact
    ? defaultRedactOptions
    : Array.isArray(configuredRedact)
      ? { ...defaultRedactOptions, paths: [...new Set([...sensitiveRedactionPaths, ...configuredPaths])] }
      : {
        ...configuredRedact,
        paths: [...new Set([...sensitiveRedactionPaths, ...configuredPaths])],
      }
  return pino({
    ...baseLoggerOptions,
    ...options,
    redact,
  }, destination)
}

const logger = createLogger()

/**
 * @param {AppLogger} [loggerInstance]
 * @returns {PinoHttpOptions}
 */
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
        /** @type {HttpLogRequest & { raw?: HttpLogRequest }} */
        const request = req
        return {
          id: req.id,
          method: req.method,
          route: request.raw?.route?.path,
          baseUrl: request.raw?.baseUrl,
        }
      },
      /** @param {{ type?: string, name?: string, message?: string, stack?: string }} error */
      err(error) {
        return {
          type: error.type || error.name || 'Error',
          message: error.message,
          ...(error.stack ? { stack: error.stack } : {}),
        }
      },
    },
  }
}

/** @type {AppLogger} */
export default logger
