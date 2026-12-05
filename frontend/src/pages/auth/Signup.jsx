import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import useAuth from '../../hooks/useAuth.js'
import api from '../../services/api.js'
import isValidEmailAddress from '../../utils/isValidEmailAddress.js'

export default function Signup() {
  const { user, loading: sessionLoading, sessionError, retrySession } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ name: '', email: '', password: '', confirmPassword: '' })
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  if (sessionLoading) return <main className="auth-page"><p role="status">Checking your session…</p></main>
  if (user) return <Navigate to="/dashboard" replace />

  function updateField(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    const { name, email, password, confirmPassword } = form
    if (name.trim().length < 2) return setError('Name must be at least 2 characters.')
    const normalizedEmail = email.trim()
    if (!isValidEmailAddress(normalizedEmail)) return setError('Enter a valid email address.')
    if (password.length < 8) return setError('Password must be at least 8 characters.')
    if (password !== confirmPassword) return setError('Passwords do not match.')

    setSubmitting(true)
    try {
      const { data } = await api.post('/auth/register', { name: name.trim(), email: normalizedEmail, password })
      void navigate('/login', { replace: true, state: { notice: data.message } })
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to create your account. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="auth-shell">
      <aside className="auth-aside" aria-label="About Quilspace">
        <Link className="brand" to="/signup" aria-label="Quilspace home">
          <span className="brand-mark" aria-hidden="true">Q</span>
          <span>Quilspace</span>
        </Link>
        <div className="auth-aside-copy">
          <p className="auth-aside-kicker">A place for your thoughts</p>
          <h2>Make room for what matters.</h2>
          <p>Keep your ideas, plans, and everyday notes in one thoughtful workspace.</p>
        </div>
        <p className="auth-aside-footer">A little more space to think clearly.</p>
      </aside>
      <section className="auth-content" aria-labelledby="signup-title">
        <div className="auth-panel">
          <p className="auth-kicker">Get started</p>
          <h1 id="signup-title">Create your account</h1>
          <p className="auth-description">Set up your Quilspace and keep the things you want to remember close.</p>
          {sessionError && (
            <div className="form-message error session-message" role="alert">
              <p>{sessionError}</p>
              <button className="session-retry" type="button" onClick={retrySession}>Try again</button>
            </div>
          )}
          <form onSubmit={handleSubmit} noValidate>
            {error && <p className="form-message error" role="alert">{error}</p>}
            <label htmlFor="name">Name</label>
            <input id="name" name="name" type="text" autoComplete="name" value={form.name} onChange={updateField} required />
            <label htmlFor="email">Email</label>
            <input id="email" name="email" type="email" autoComplete="email" value={form.email} onChange={updateField} required />
            <label htmlFor="password">Password</label>
            <input id="password" name="password" type="password" autoComplete="new-password" minLength={8} value={form.password} onChange={updateField} required />
            <label htmlFor="confirmPassword">Confirm password</label>
            <input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" value={form.confirmPassword} onChange={updateField} required />
            <button className="primary-button" type="submit" disabled={submitting}>
              {submitting ? 'Creating account…' : 'Create account'}
            </button>
          </form>
          <p className="auth-footer">Already have an account? <Link to="/login">Sign in</Link></p>
        </div>
      </section>
    </main>
  )
}
