import { afterEach, describe, it } from 'mocha'
import { expect } from 'chai'
import express from 'express'
import pinoHttp from 'pino-http'
import { Writable } from 'node:stream'
import { globalErrorHandler } from '../src/app.js'
import { createLogger, createPinoHttpOptions } from '../src/config/logger.js'

describe('global error handling and request logging', () => {
  let server

  afterEach(async () => {
    if (server?.listening) {
      await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
    }
    server = undefined
  })

  async function startApp({ limit = '100kb', route } = {}) {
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
    expect(JSON.stringify(records)).not.to.include(marker)
    const errorRecords = records.filter((record) => record.level >= 50)
    expect(errorRecords).to.have.lengthOf(1)
    expect(errorRecords[0].err).to.deep.equal({ type: 'Error' })
    expect(errorRecords[0].res?.statusCode).to.equal(500)
    expect(errorRecords[0].req?.id).to.be.a('number')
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
