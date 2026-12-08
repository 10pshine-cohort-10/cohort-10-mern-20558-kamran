import 'dotenv/config'
import { randomUUID } from 'node:crypto'
import { after, afterEach, before, beforeEach, describe, it } from 'mocha'
import { expect } from 'chai'
import jwt from 'jsonwebtoken'
import mongoose from 'mongoose'
import app from '../src/app.js'
import Note from '../src/models/Note.js'
import User from '../src/models/User.js'

describe('notes API', function () {
  this.timeout(15000)

  /** @type {import('node:http').Server | undefined} */
  let server
  /** @typedef {string} NotesApiBaseUrl */
  /** @type {NotesApiBaseUrl} */
  let baseUrl
  /** @type {{ id: string, _id: import('mongoose').Types.ObjectId } | undefined} */
  let owner
  /** @type {{ id: string, _id: import('mongoose').Types.ObjectId } | undefined} */
  let otherUser
  /** @type {string | undefined} */
  let ownerToken
  let ownerEmail
  let otherUserEmail

  before(async () => {
    if (!process.env.MONGODB_URI || !process.env.JWT_SECRET) {
      throw new Error('MONGODB_URI and JWT_SECRET must be set to run Notes tests')
    }

    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(process.env.MONGODB_URI)
    }

    await User.init()
    server = app.listen(0)
    await new Promise((resolve) => server.once('listening', resolve))
    baseUrl = `http://127.0.0.1:${server.address().port}/api/notes`
  })

  beforeEach(async () => {
    const testId = randomUUID()
    ownerEmail = `notes-owner-${testId}@example.com`
    otherUserEmail = `notes-other-${testId}@example.com`

    const users = await Promise.all([
      User.create({ name: 'Note Owner', email: ownerEmail, password: 'owner-password-123' }),
      User.create({ name: 'Other User', email: otherUserEmail, password: 'other-password-123' }),
    ])
    owner = users[0]
    otherUser = users[1]

    ownerToken = jwt.sign({ sub: owner.id }, process.env.JWT_SECRET, { expiresIn: '1h' })
  })

  afterEach(async () => {
    const cleanupErrors = []

    const cleanupResults = await Promise.allSettled([
      Note.deleteMany({ user: { $in: [owner?._id, otherUser?._id].filter(Boolean) } }),
      User.deleteMany({ email: { $in: [ownerEmail, otherUserEmail].filter(Boolean) } }),
    ])
    cleanupErrors.push(...cleanupResults
      .filter((result) => result.status === 'rejected')
      .map((result) => result.reason))

    owner = undefined
    otherUser = undefined
    ownerToken = undefined
    ownerEmail = undefined
    otherUserEmail = undefined

    if (cleanupErrors.length === 1) throw cleanupErrors[0]
    if (cleanupErrors.length > 1) {
      throw new AggregateError(cleanupErrors, 'Notes test data cleanup failed.')
    }
  })

  after(async () => {
    const cleanupErrors = []

    try {
      if (server) {
        await new Promise((resolve, reject) => {
          server.close((error) => error ? reject(error) : resolve())
        })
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

    if (cleanupErrors.length === 1) throw cleanupErrors[0]
    if (cleanupErrors.length > 1) {
      throw new AggregateError(cleanupErrors, 'Notes test cleanup failed.')
    }
  })

  /**
   * @param {string} path
   * @param {{ method?: string, token?: string, body?: Record<string, unknown> }} [options]
   * @returns {Promise<Response>}
   */
  async function request(path, { method = 'GET', token, body } = {}) {
    const headers = {}
    if (token) headers.Authorization = `Bearer ${token}`
    if (body !== undefined) headers['Content-Type'] = 'application/json'

    return fetch(`${baseUrl}${path}`, {
      method,
      headers,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    })
  }

  /**
   * @param {{ id: string }} user
   * @param {{ title?: string, content?: string | null }} [values]
   * @returns {Promise<{ id: string, _id: import('mongoose').Types.ObjectId, title: string, content: string } & import('mongoose').Document>}
   */
  async function createNoteFor(user, values = {}) {
    return Note.create({
      title: 'Test note',
      content: 'Test content',
      user: user.id,
      ...values,
    })
  }

  it('rejects unauthenticated requests to every Notes endpoint', async () => {
    const noteId = new mongoose.Types.ObjectId().toString()
    const responses = await Promise.all([
      request('/', { method: 'POST', body: { title: 'No access' } }),
      request('/'),
      request(`/${noteId}`),
      request(`/${noteId}`, { method: 'PATCH', body: { title: 'No access' } }),
      request(`/${noteId}`, { method: 'DELETE' }),
    ])

    expect(responses.map((response) => response.status)).to.deep.equal([401, 401, 401, 401, 401])
  })

  it('allows an authenticated user to create a note', async () => {
    const response = await request('/', {
      method: 'POST',
      token: ownerToken,
      body: { title: 'Planning', content: 'Prepare weekly priorities' },
    })
    const { note } = await response.json()

    expect(response.status).to.equal(201)
    expect(note).to.include({ title: 'Planning', content: 'Prepare weekly priorities' })
    expect(note.user).to.equal(owner.id)
  })

  it('normalizes explicit null content to an empty string on create and PATCH', async () => {
    const createResponse = await request('/', {
      method: 'POST',
      token: ownerToken,
      body: { title: 'Null content', content: null },
    })
    const { note: createdNote } = await createResponse.json()
    expect(createResponse.status).to.equal(201)
    expect(createdNote.content).to.equal('')

    const patchResponse = await request(`/${createdNote._id}`, {
      method: 'PATCH',
      token: ownerToken,
      body: { content: null },
    })
    const { note: patchedNote } = await patchResponse.json()
    expect(patchResponse.status).to.equal(200)
    expect(patchedNote.content).to.equal('')
  })

  it('allows an authenticated user to retrieve their notes', async () => {
    const firstNote = await createNoteFor(owner, { title: 'First note' })
    const secondNote = await createNoteFor(owner, { title: 'Second note' })

    const response = await request('/', { token: ownerToken })
    const { notes } = await response.json()

    expect(response.status).to.equal(200)
    expect(notes.map((note) => note._id)).to.have.members([
      firstNote.id,
      secondNote.id,
    ])
  })

  it('does not include another user’s notes in the notes list', async () => {
    const ownNote = await createNoteFor(owner)
    await createNoteFor(otherUser)

    const response = await request('/', { token: ownerToken })
    const { notes } = await response.json()

    expect(response.status).to.equal(200)
    expect(notes).to.have.lengthOf(1)
    expect(notes[0]._id).to.equal(ownNote.id)
  })

  it('allows a user to retrieve a single owned note', async () => {
    const note = await createNoteFor(owner)

    const response = await request(`/${note.id}`, { token: ownerToken })
    const { note: result } = await response.json()

    expect(response.status).to.equal(200)
    expect(result._id).to.equal(note.id)
  })

  it('does not allow a user to retrieve another user’s note', async () => {
    const note = await createNoteFor(otherUser)

    const response = await request(`/${note.id}`, { token: ownerToken })

    expect(response.status).to.equal(404)
  })

  it('allows a user to update their own note', async () => {
    const note = await createNoteFor(owner)

    const response = await request(`/${note.id}`, {
      method: 'PATCH',
      token: ownerToken,
      body: { title: 'Updated title', content: 'Updated content' },
    })
    const { note: result } = await response.json()

    expect(response.status).to.equal(200)
    expect(result).to.include({ title: 'Updated title', content: 'Updated content' })
  })

  it('does not allow a user to update another user’s note', async () => {
    const note = await createNoteFor(otherUser)

    const response = await request(`/${note.id}`, {
      method: 'PATCH',
      token: ownerToken,
      body: { title: 'Changed by another user' },
    })
    const unchangedNote = await Note.findById(note.id)

    expect(response.status).to.equal(404)
    expect(unchangedNote.title).to.equal('Test note')
  })

  it('allows a user to delete their own note', async () => {
    const note = await createNoteFor(owner)

    const response = await request(`/${note.id}`, {
      method: 'DELETE',
      token: ownerToken,
    })
    const body = await response.json()

    expect(response.status).to.equal(200)
    expect(body.message).to.be.a('string')
    expect(await Note.findById(note.id)).to.equal(null)
  })

  it('does not allow a user to delete another user’s note', async () => {
    const note = await createNoteFor(otherUser)

    const response = await request(`/${note.id}`, {
      method: 'DELETE',
      token: ownerToken,
    })

    expect(response.status).to.equal(404)
    expect(await Note.findById(note.id)).to.exist
  })

  it('returns 400 for invalid note IDs', async () => {
    const responses = await Promise.all([
      request('/invalid-id', { token: ownerToken }),
      request('/invalid-id', {
        method: 'PATCH',
        token: ownerToken,
        body: { title: 'Updated title' },
      }),
      request('/invalid-id', { method: 'DELETE', token: ownerToken }),
    ])

    expect(responses.map((response) => response.status)).to.deep.equal([400, 400, 400])
  })

  it('returns 404 for notes that do not exist', async () => {
    const missingId = new mongoose.Types.ObjectId().toString()
    const responses = await Promise.all([
      request(`/${missingId}`, { token: ownerToken }),
      request(`/${missingId}`, {
        method: 'PATCH',
        token: ownerToken,
        body: { title: 'Updated title' },
      }),
      request(`/${missingId}`, { method: 'DELETE', token: ownerToken }),
    ])

    expect(responses.map((response) => response.status)).to.deep.equal([404, 404, 404])
  })

  it('rejects a note without a title', async () => {
    const response = await request('/', {
      method: 'POST',
      token: ownerToken,
      body: { content: 'A note without a title' },
    })

    expect(response.status).to.equal(400)
  })
})
