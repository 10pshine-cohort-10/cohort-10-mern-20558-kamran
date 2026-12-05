export default function isValidEmailAddress(email) {
  if (typeof email !== 'string' || /\s/.test(email)) return false

  const atIndex = email.indexOf('@')
  const lastDotIndex = email.lastIndexOf('.')

  return atIndex > 0
    && atIndex === email.lastIndexOf('@')
    && lastDotIndex > atIndex + 1
    && lastDotIndex < email.length - 1
}
