import { describe, it } from 'mocha'
import { expect } from 'chai'
import { isValidEmailAddress } from '../src/models/User.js'

describe('email validation', () => {
  it('accepts addresses matching the existing model validation rules', () => {
    for (const email of ['taylor@example.com', 'first.last+tag@example.co.uk', 'a@b.c', 'a@b..c']) {
      expect(isValidEmailAddress(email), email).to.equal(true)
    }
  })

  it('rejects malformed addresses and values with extra separators or whitespace', () => {
    for (const email of ['', 'missing-at.example.com', '@example.com', 'taylor@localhost', 'taylor@@example.com', 'taylor @example.com']) {
      expect(isValidEmailAddress(email), email).to.equal(false)
    }
  })

  it('handles long malformed addresses with linear string checks', () => {
    expect(isValidEmailAddress(`${'a'.repeat(100_000)}@`)).to.equal(false)
  })
})
