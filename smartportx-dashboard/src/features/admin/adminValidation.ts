export const USERNAME_RE = /^[A-Za-z0-9_]+$/
export const PASSWORD_RE = /^(?=.*[A-Z])(?=.*[0-9])(?=.*[^A-Za-z0-9]).+$/

export function validateCreateUser(form: {
  username: string
  email: string
  displayName: string
  password: string
}) {
  const username = form.username.trim()
  const email = form.email.trim()
  const displayName = form.displayName.trim()
  const password = form.password
  if (username.length < 3 || username.length > 50 || !USERNAME_RE.test(username)) {
    return 'Username must be 3-50 chars and contain only letters, digits, or underscore.'
  }
  if (!email) return 'Email is required.'
  if (displayName.length < 2 || displayName.length > 100) {
    return 'Display name must be 2-100 characters.'
  }
  if (password.length < 8 || password.length > 128 || !PASSWORD_RE.test(password)) {
    return 'Password must be 8-128 chars and include an uppercase letter, a digit, and a special character.'
  }
  return null
}
