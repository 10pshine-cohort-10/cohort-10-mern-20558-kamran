import { afterEach, describe, it } from 'mocha'
import { expect } from 'chai'
import express from 'express'
import pino from 'pino'
import pinoHttp from 'pino-http'
import { Writable } from 'node:stream'
import { globalErrorHandler } from '../src/app.js'
import { sensitiveRedactionPaths } from '../src/config/logger.js'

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
    const testLogger = pino({ level: 'trace' }, stream)
    const app = express()
    app.use(pinoHttp({
      logger: testLogger,
      customLogLevel(_req, res) {
        if (res.statusCode >= 500) return 'error'
        if (res.statusCode >= 400) return 'warn'
        return 'info'
      },
    }))
    app.use(express.json({ limit }))
    if (route) route(app)
    app.use(globalErrorHandler)
    server = app.listen(0)
    await new Promise((resolve) => server.once('listening', resolve))
    return { url: `http://127.0.0.1:${server.address().port}`, records }
  }

  it('returns 400 for malformed JSON', async () => {
    const { url } = await startApp({ route: (app) => app.post('/', (_req, res) => res.sendStatus(200)) })
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{invalid',
    })

    expect(response.status).to.equal(400)
    expect(await response.json()).to.deep.equal({ message: 'Request body must be valid JSON.' })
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
    const { url, records } = await startApp({
      route: (app) => app.get('/', (_req, _res, next) => next(new Error('private failure detail'))),
    })
    const response = await fetch(url)
    const body = await response.json()

    expect(response.status).to.equal(500)
    expect(body).to.deep.equal({ message: 'An unexpected server error occurred.' })
    expect(JSON.stringify(body)).not.to.include('private failure detail')
    const errorRecords = records.filter((record) => record.level >= 50)
    expect(errorRecords).to.have.lengthOf(1)
    expect(errorRecords[0].err?.message).to.equal('private failure detail')
    expect(errorRecords[0].res?.statusCode).to.equal(500)
  })

  it('redacts sensitive fields at root and nested paths', () => {
    const records = []
    const stream = new Writable({
      write(chunk, _encoding, callback) {
        records.push(chunk.toString())
        callback()
      },
    })
    const testLogger = pino({ redact: { paths: sensitiveRedactionPaths, censor: '[REDACTED]' } }, stream)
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
