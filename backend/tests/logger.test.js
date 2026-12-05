import { describe, it } from 'mocha'
import { expect } from 'chai'
import { Writable } from 'node:stream'
import { createLogger } from '../src/config/logger.js'

/** @param {Parameters<typeof createLogger>[0]} options */
function createCapturedLogger(options = {}) {
  /** @type {string[]} */
  const records = []
  const destination = new Writable({
    write(chunk, _encoding, callback) {
      records.push(chunk.toString())
      callback()
    },
  })

  return { logger: createLogger({ level: 'trace', ...options }, destination), records }
}

describe('logger redaction options', () => {
  it('supports array paths while retaining default sensitive-data redaction', () => {
    const { logger, records } = createCapturedLogger({ redact: ['privateField'] })
    logger.info({ privateField: 'custom-secret', password: 'password-secret' })

    expect(records).to.have.lengthOf(1)
    expect(records[0]).to.include('[REDACTED]')
    expect(records[0]).not.to.include('custom-secret')
    expect(records[0]).not.to.include('password-secret')
  })

  it('supports object-form redaction and preserves custom options', () => {
    const { logger, records } = createCapturedLogger({
      redact: { paths: ['privateField'], censor: '[CUSTOM REDACTION]' },
    })
    logger.info({ privateField: 'custom-secret', token: 'token-secret' })

    expect(records).to.have.lengthOf(1)
    expect(records[0]).to.include('[CUSTOM REDACTION]')
    expect(records[0]).not.to.include('custom-secret')
    expect(records[0]).not.to.include('token-secret')
  })

  it('keeps default sensitive-data redaction when custom paths are omitted', () => {
    const { logger, records } = createCapturedLogger()
    logger.info({ password: 'password-secret', authorization: 'auth-secret' })

    expect(records).to.have.lengthOf(1)
    expect(records[0]).not.to.include('password-secret')
    expect(records[0]).not.to.include('auth-secret')
    expect(records[0].match(/\[REDACTED\]/g)).to.have.lengthOf(2)
  })
})
