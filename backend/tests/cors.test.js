import { after, before, describe, it } from 'mocha'
import { expect } from 'chai'
import app from '../src/app.js'

describe('frontend CORS policy', () => {
  let server
  let baseUrl

  before(async () => {
    server = app.listen(0)
    await new Promise((resolve) => server.once('listening', resolve))
    baseUrl = `http://127.0.0.1:${server.address().port}`
  })

  after(async () => {
    if (!server?.listening) return
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve())
    })
  })

  async function preflight(origin) {
    return fetch(`${baseUrl}/api/auth/login`, {
      method: 'OPTIONS',
      headers: {
        Origin: origin,
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'content-type,authorization',
      },
    })
  }

  it('reflects a trusted frontend origin without enabling cookie credentials', async () => {
    const response = await preflight('http://localhost:5173')

    expect(response.status).to.equal(204)
    expect(response.headers.get('access-control-allow-origin')).to.equal('http://localhost:5173')
    expect(response.headers.get('access-control-allow-credentials')).to.equal(null)
    expect(response.headers.get('access-control-allow-headers')).to.include('authorization')
  })

  it('does not grant CORS access to an untrusted origin', async () => {
    const response = await preflight('https://untrusted.example')

    expect(response.headers.get('access-control-allow-origin')).to.equal(null)
  })
})
