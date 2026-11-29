import { describe, expect, it } from 'vitest'
import { validateCreateUser } from './adminValidation'

describe('validateCreateUser', () => {
  it('rejects invalid usernames and passwords', () => {
    expect(
      validateCreateUser({
        username: 'bad-user',
        email: 'a@b.com',
        displayName: 'Ops',
        password: 'short',
      }),
    ).toContain('Username')

    expect(
      validateCreateUser({
        username: 'valid_user',
        email: 'a@b.com',
        displayName: 'Ops',
        password: 'alllowercase1',
      }),
    ).toContain('Password')
  })

  it('accepts valid backend-aligned payload fields', () => {
    expect(
      validateCreateUser({
        username: 'valid_user',
        email: 'ops@example.com',
        displayName: 'Ops User',
        password: 'StrongPass1!',
      }),
    ).toBeNull()
  })
})
