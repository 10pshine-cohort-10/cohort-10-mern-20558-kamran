import { describe, expect, it } from '@jest/globals'
import isValidEmailAddress from './isValidEmailAddress.js'

describe('isValidEmailAddress', () => {
  it.each([
    'taylor@example.com',
    'first.last+tag@example.co.uk',
    'a@b.c',
    'a@b..c',
  ])('accepts addresses matching the existing validation rules: %s', (email) => {
    expect(isValidEmailAddress(email)).toBe(true)
  })

  it.each([
    '',
    'missing-at.example.com',
    '@example.com',
    'taylor@localhost',
    'taylor@@example.com',
    'taylor @example.com',
    'taylor@example.com ',
    null,
  ])('rejects invalid email values: %s', (email) => {
    expect(isValidEmailAddress(email)).toBe(false)
  })

  it('handles a long malformed address without regex backtracking', () => {
    expect(isValidEmailAddress(`${'a'.repeat(100_000)}@`)).toBe(false)
  })
})
