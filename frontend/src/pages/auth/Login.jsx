import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import useAuth from '../../hooks/useAuth.js'
import api from '../../services/api.js'
import isValidEmailAddress from '../../utils/isValidEmailAddress.js'

export default function Login() {
  const { user, loading: sessionLoading, sessionError, retrySession, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const notice = location.state?.notice
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  if (sessionLoading) return <main className="auth-page"><p role="status">Checking your session…</p></main>
  if (user) return <Navigate to="/dashboard" replace />

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    const normalizedEmail = email.trim()
    if (!isValidEmailAddress(normalizedEmail) || !password) {
      setError('Enter a valid email and your password.')
      return
    }

    setSubmitting(true)
    try {
      const { data } = await api.post('/auth/login', { email: normalizedEmail, password })
      login(data)
      void navigate(location.state?.from || '/dashboard', { replace: true })
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to sign in. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="auth-shell">
      <aside className="auth-aside" aria-label="About Quilspace">
        <Link className="brand" to="/login" aria-label="Quilspace home">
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
      <section className="auth-content" aria-labelledby="login-title">
        <div className="auth-panel">
          <p className="auth-kicker">Welcome back</p>
          <h1 id="login-title">Sign in to Quilspace</h1>
          <p className="auth-description">Enter your details to continue to your notes.</p>
          {sessionError && (
            <div className="form-message error session-message" role="alert">
              <p>{sessionError}</p>
              <button className="session-retry" type="button" onClick={retrySession}>Try again</button>
            </div>
          )}
          <form onSubmit={handleSubmit} noValidate>
            {notice && <p className="form-message success" role="status">{notice}</p>}
            {error && <p className="form-message error" role="alert">{error}</p>}
            <label htmlFor="email">Email</label>
            <input id="email" name="email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
            <label htmlFor="password">Password</label>
            <input id="password" name="password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
            <button className="primary-button" type="submit" disabled={submitting}>
              {submitting ? 'Signing in…' : 'Sign in'}
            </button>
          </form>
          <p className="auth-footer">New to Quilspace? <Link to="/signup">Create an account</Link></p>
        </div>
      </section>
    </main>
  )
}
