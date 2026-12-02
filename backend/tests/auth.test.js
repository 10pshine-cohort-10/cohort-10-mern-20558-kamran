import 'dotenv/config'
import { after, before, beforeEach, describe, it } from 'mocha'
import { expect } from 'chai'
import mongoose from 'mongoose'
import app from '../src/app.js'
import User from '../src/models/User.js'

describe('authentication API', function () {
  this.timeout(15000)

  let server
  let baseUrl
  const email = `auth-test-${Date.now()}@example.com`
  const password = 'correct-horse-123'

  before(async () => {
    if (!process.env.MONGODB_URI || !process.env.JWT_SECRET) {
      throw new Error('MONGODB_URI and JWT_SECRET must be set to run auth tests')
    }
    await mongoose.connect(process.env.MONGODB_URI)
    await User.init()
    server = app.listen(0)
    await new Promise((resolve) => server.once('listening', resolve))
    baseUrl = `http://127.0.0.1:${server.address().port}/api/auth`
  })

  beforeEach(async () => {
    await User.deleteMany({ email })
  })

  after(async () => {
    const cleanupErrors = []

    try {
      if (mongoose.connection.readyState === 1) {
        await User.deleteMany({ email })
      }
    } catch (error) {
      cleanupErrors.push(error)
    }

    try {
      if (mongoose.connection.readyState !== 0) {
        await mongoose.disconnect()
      }
    } catch (error) {
      cleanupErrors.push(error)
    }

    try {
      if (server) {
        await new Promise((resolve, reject) => {
          server.close((error) => error ? reject(error) : resolve())
        })
      }
    } catch (error) {
      cleanupErrors.push(error)
    }

    if (cleanupErrors.length === 1) throw cleanupErrors[0]
    if (cleanupErrors.length > 1) {
      throw new AggregateError(cleanupErrors, 'Authentication test cleanup failed.')
    }
  })

  async function registerAccount() {
    return fetch(`${baseUrl}/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Test User', email, password }),
    })
  }

  it('registers a user with a hashed password and safe response', async () => {
    const response = await registerAccount()
    const body = await response.json()
    const user = await User.findOne({ email }).select('+password')

    expect(response.status).to.equal(201)
    expect(body.user).to.include({ name: 'Test User', email })
    expect(body.user).not.to.have.property('password')
    expect(user.password).not.to.equal(password)
  })

  it('rejects duplicate emails', async () => {
    await registerAccount()
    const response = await registerAccount()
    expect(response.status).to.equal(409)
  })

  it('rejects missing or invalid registration fields', async () => {
    const missing = await fetch(`${baseUrl}/register`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }),
    })
    const invalid = await fetch(`${baseUrl}/register`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'A', email: 'bad-email', password: 'short' }),
    })
    expect(missing.status).to.equal(400)
    expect(invalid.status).to.equal(400)
  })

  it('rejects passwords that exceed bcrypt’s 72-byte limit', async () => {
    const oversizedPassword = 'é'.repeat(37)
    const registerResponse = await fetch(`${baseUrl}/register`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Test User', email, password: oversizedPassword }),
    })
    await registerAccount()
    const loginResponse = await fetch(`${baseUrl}/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: oversizedPassword }),
    })

    expect(registerResponse.status).to.equal(400)
    expect(loginResponse.status).to.equal(401)
  })

  it('logs in and returns a token with safe user information', async () => {
    await registerAccount()
    const response = await fetch(`${baseUrl}/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })
    const body = await response.json()
    expect(response.status).to.equal(200)
    expect(body.token).to.be.a('string')
    expect(body.user).not.to.have.property('password')
  })

  it('rejects an incorrect password and a missing account', async () => {
    await registerAccount()
    const wrongPassword = await fetch(`${baseUrl}/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'wrong-password' }),
    })
    const missingUser = await fetch(`${baseUrl}/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'missing@example.com', password }),
    })
    expect(wrongPassword.status).to.equal(401)
    expect(missingUser.status).to.equal(401)
  })

  it('protects /me against missing and invalid tokens', async () => {
    const missing = await fetch(`${baseUrl}/me`)
    const invalid = await fetch(`${baseUrl}/me`, { headers: { Authorization: 'Bearer invalid-token' } })
    expect(missing.status).to.equal(401)
    expect(invalid.status).to.equal(401)
  })

  it('returns the safe current user for a valid token', async () => {
    await registerAccount()
    const loginResponse = await fetch(`${baseUrl}/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })
    const { token } = await loginResponse.json()
    const response = await fetch(`${baseUrl}/me`, { headers: { Authorization: `Bearer ${token}` } })
    const body = await response.json()
    expect(response.status).to.equal(200)
    expect(body.user).to.include({ name: 'Test User', email })
    expect(body.user).not.to.have.property('password')
  })
})
