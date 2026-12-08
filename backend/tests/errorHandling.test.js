import { afterEach, describe, it } from 'mocha'
import { expect } from 'chai'
import express from 'express'
import pinoHttp from 'pino-http'
import { Writable } from 'node:stream'
import { globalErrorHandler } from '../src/app.js'
import { createLogger, createPinoHttpOptions } from '../src/config/logger.js'

describe('global error handling and request logging', () => {
  /** @type {import('node:http').Server | undefined} */
  let server

  afterEach(async () => {
    if (server?.listening) {
      await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
    }
    server = undefined
  })

  /**
   * @typedef {{ limit?: string, route?: (app: import('express').Express) => void }} SetupOptions
   * @typedef {{ type?: string, message?: string, stack?: string }} CapturedErrorRecord
   * @typedef {{ id?: number | string }} CapturedRequestRecord
   * @typedef {{ statusCode?: number }} CapturedResponseRecord
   * @typedef {{ [key: string]: unknown, level?: number, msg?: string, err?: CapturedErrorRecord, req?: CapturedRequestRecord, res?: CapturedResponseRecord }} CapturedLogRecord
   * @param {SetupOptions} [options]
   * @returns {Promise<{ url: string, records: CapturedLogRecord[] }>}
   */
  async function startApp({ limit = '100kb', route } = {}) {
    /** @type {CapturedLogRecord[]} */
    const records = []
    const stream = new Writable({
      write(chunk, _encoding, callback) {
        records.push(JSON.parse(chunk.toString()))
        callback()
      },
    })
    const testLogger = createLogger({ level: 'trace' }, stream)
    const app = express()
    app.use(pinoHttp(createPinoHttpOptions(testLogger)))
    app.use(express.json({ limit }))
    if (route) route(app)
    app.use(globalErrorHandler)
    server = app.listen(0)
    await new Promise((resolve) => server.once('listening', resolve))
    return { url: `http://127.0.0.1:${server.address().port}`, records }
  }

  it('returns 400 for malformed JSON', async () => {
    const { url, records } = await startApp({ route: (app) => app.post('/', (_req, res) => res.sendStatus(200)) })
    const marker = 'MALFORMED_BODY_UNIQUE_MARKER'
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: `{"marker":"${marker}"`,
    })

    expect(response.status).to.equal(400)
    expect(await response.json()).to.deep.equal({ message: 'Request body must be valid JSON.' })
    expect(JSON.stringify(records)).not.to.include(marker)
  })

  it('returns 413 for oversized JSON payloads', async () => {
    const { url } = await startApp({ limit: '32b', route: (app) => app.post('/', (_req, res) => res.sendStatus(200)) })
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: 'x'.repeat(128) }),
    })

    expect(response.status).to.equal(413)
    expect(await response.json()).to.deep.equal({ message: 'Request body is too large.' })
  })

  it('returns a generic 500 and records request and error logs', async () => {
    const marker = 'SENSITIVE_EXCEPTION_MESSAGE_MARKER'
    const { url, records } = await startApp({
      route: (app) => app.get('/', (_req, _res, next) => next(new Error(marker))),
    })
    const response = await fetch(url)
    const body = await response.json()

    expect(response.status).to.equal(500)
    expect(body).to.deep.equal({ message: 'An unexpected server error occurred.' })
    expect(JSON.stringify(body)).not.to.include(marker)
    const errorRecords = records.filter((record) => record.level >= 50)
    expect(errorRecords.some((record) => (
      record.err?.type === 'Error'
      && record.err.message === marker
      && typeof record.err.stack === 'string'
      && record.msg === 'Unexpected request error'
    )), JSON.stringify(errorRecords)).to.equal(true)
    expect(JSON.stringify(body)).not.to.include(marker)
    const responseRecord = errorRecords.find((record) => record.res?.statusCode === 500)
    expect(responseRecord?.req?.id).to.be.a('number')
  })

  it('redacts request note content and credentials from unexpected error diagnostics', async () => {
    const noteContent = '<p>private note diagnostic</p>'
    const password = 'private-password-diagnostic'
    const { url, records } = await startApp({
      route: (app) => app.post('/', (req, _res, next) => {
        next(new Error(`${noteContent} ${password} private-token-diagnostic ${req.get('Authorization')}`))
      }),
    })
    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer private-token-diagnostic' },
      body: JSON.stringify({ content: noteContent, password }),
    })

    const serializedRecords = JSON.stringify(records)
    for (const secret of [noteContent, password, 'private-token-diagnostic', 'Bearer private-token-diagnostic']) {
      expect(serializedRecords).not.to.include(secret)
    }
    expect(serializedRecords).to.include('[REDACTED]')
  })

  it('redacts sensitive request values used as an error name', async () => {
    const sensitiveName = 'sensitive-error-name-marker'
    const { url, records } = await startApp({
      route: (app) => app.post('/', (req, _res, next) => {
        const error = new Error('Unexpected failure')
        error.name = req.body.secret
        next(error)
      }),
    })
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret: sensitiveName }),
    })

    expect(response.status).to.equal(500)
    expect(await response.json()).to.deep.equal({ message: 'An unexpected server error occurred.' })
    expect(JSON.stringify(records)).not.to.include(sensitiveName)
    expect(JSON.stringify(records)).to.include('[REDACTED]')
  })

  it('redacts query, route, and non-string body values used as an error name', async () => {
    const routeSecret = 'private-route-name-marker'
    const querySecret = 'private-query-name-marker'
    const bodySecret = 8675309
    const { url, records } = await startApp({
      route: (app) => app.post('/:routeSecret', (req, _res, next) => {
        const error = new Error('Unexpected failure')
        error.name = `${req.params.routeSecret}-${req.query.secret}-${req.body.pin}`
        next(error)
      }),
    })
    const response = await fetch(`${url}/${routeSecret}?secret=${querySecret}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin: bodySecret }),
    })

    expect(response.status).to.equal(500)
    expect(await response.json()).to.deep.equal({ message: 'An unexpected server error occurred.' })
    const serializedRecords = JSON.stringify(records)
    for (const secret of [routeSecret, querySecret, String(bodySecret)]) {
      expect(serializedRecords, `captured logs should redact ${secret}`).not.to.include(secret)
    }
    expect(serializedRecords).to.include('[REDACTED]')
  })

  it('redacts raw and decoded percent-encoded path values used as an error name', async () => {
    const decodedSecret = 'private-path-secret-marker'
    const encodedSecret = 'private-path-secret%2Dmarker'
    const { url, records } = await startApp({
      route: (app) => app.get('/:secret', (req, _res, next) => {
        const error = new Error('Unexpected failure')
        error.name = req.originalUrl.split('/').at(-1)
        next(error)
      }),
    })
    const response = await fetch(`${url}/${encodedSecret}`)

    expect(response.status).to.equal(500)
    expect(await response.json()).to.deep.equal({ message: 'An unexpected server error occurred.' })
    const serializedRecords = JSON.stringify(records)
    expect(serializedRecords).not.to.include(encodedSecret)
    expect(serializedRecords).not.to.include(decodedSecret)
  })

  it('redacts raw and decoded percent-encoded query values used as an error name', async () => {
    const decodedSecret = 'private-query-secret-marker'
    const encodedSecret = 'private-query-secret%2Dmarker'
    const { url, records } = await startApp({
      route: (app) => app.get('/', (req, _res, next) => {
        const error = new Error('Unexpected failure')
        error.name = req.originalUrl.split('=')[1]
        next(error)
      }),
    })
    const response = await fetch(`${url}/?secret=${encodedSecret}`)

    expect(response.status).to.equal(500)
    expect(await response.json()).to.deep.equal({ message: 'An unexpected server error occurred.' })
    const serializedRecords = JSON.stringify(records)
    expect(serializedRecords).not.to.include(encodedSecret)
    expect(serializedRecords).not.to.include(decodedSecret)
  })

  it('handles malformed percent encoding while redacting the raw value', async () => {
    const malformedSecret = 'private-malformed-%ZZ-secret'
    const { url, records } = await startApp({
      route: (app) => app.get('/', (req, _res, next) => {
        const error = new Error('Unexpected failure')
        error.name = req.originalUrl.split('=')[1]
        next(error)
      }),
    })
    const response = await fetch(`${url}/?secret=${malformedSecret}`)

    expect(response.status).to.equal(500)
    expect(await response.json()).to.deep.equal({ message: 'An unexpected server error occurred.' })
    expect(JSON.stringify(records)).not.to.include(malformedSecret)
  })

  it('redacts longer overlapping sensitive values before their shorter substrings', async () => {
    const shortSecret = 'shared-secret'
    const longSecret = 'shared-secret-private-suffix'
    const { url, records } = await startApp({
      route: (app) => app.post('/', (req, _res, next) => {
        const error = new Error('Unexpected failure')
        error.name = req.body.fullSecret
        next(error)
      }),
    })
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ shortSecret, fullSecret: longSecret }),
    })

    expect(response.status).to.equal(500)
    expect(await response.json()).to.deep.equal({ message: 'An unexpected server error occurred.' })
    const serializedRecords = JSON.stringify(records)
    expect(serializedRecords).not.to.include(longSecret)
    expect(serializedRecords).not.to.include('private-suffix')
    expect(serializedRecords).to.include('[REDACTED]')
  })

  it('logs a mounted route and base URL without the raw URL', async () => {
    const { url, records } = await startApp({
      route: (app) => {
        const router = express.Router()
        router.get('/:noteId', (_req, res) => res.sendStatus(204))
        app.use('/api/notes', router)
      },
    })
    await fetch(`${url}/api/notes/private-note-id`)

    expect(records.at(-1).req.id).to.be.a('number')
    expect(records.at(-1).route).to.equal('/:noteId')
    expect(records.at(-1).baseUrl).to.equal('/api/notes')
    expect(JSON.stringify(records)).not.to.include('/api/notes/private-note-id')
  })

  it('returns safe client errors for other parser 4xx errors', async () => {
    const { url, records } = await startApp({
      route: (app) => {
        app.get('/status', (_req, _res, next) => {
          next(Object.assign(new Error('sensitive parser message'), { status: 422, type: 'entity.verify.failed' }))
        })
        app.get('/status-code', (_req, _res, next) => {
          next(Object.assign(new Error('sensitive parser message'), { statusCode: 429, type: 'entity.verify.failed' }))
        })
      },
    })
    const responses = await Promise.all([fetch(`${url}/status`), fetch(`${url}/status-code`)])

    expect(responses.map((response) => response.status)).to.deep.equal([422, 429])
    for (const response of responses) {
      expect(await response.json()).to.deep.equal({ message: 'Request could not be processed.' })
    }
    expect(records.filter((record) => record.msg === 'Request rejected').map((record) => record.status))
      .to.have.members([422, 429])
    expect(JSON.stringify(records)).not.to.include('sensitive parser message')
  })

  it('redacts sensitive fields at root and nested paths', () => {
    const records = []
    const stream = new Writable({
      write(chunk, _encoding, callback) {
        records.push(chunk.toString())
        callback()
      },
    })
    const testLogger = createLogger({ level: 'trace' }, stream)
    testLogger.info({
      password: 'root-password',
      user: { password: 'user-password', accessToken: 'user-access-token' },
      req: { body: { password: 'body-password' }, headers: { authorization: 'bearer-token' } },
      token: 'root-token',
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
      authorization: 'root-authorization',
      secret: 'root-secret',
      JWT_SECRET: 'jwt-secret',
    })

    expect(records).to.have.lengthOf(1)
    for (const sensitiveValue of [
      'root-password', 'user-password', 'user-access-token', 'body-password',
      'bearer-token', 'root-token', 'access-token', 'refresh-token',
      'root-authorization', 'root-secret', 'jwt-secret',
    ]) {
      expect(records[0]).not.to.include(sensitiveValue)
    }
    expect(records[0].match(/\[REDACTED\]/g)).to.have.lengthOf(11)
  })
})
