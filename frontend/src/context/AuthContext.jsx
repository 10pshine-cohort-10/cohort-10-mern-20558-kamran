import { createContext, useCallback, useEffect, useState } from 'react'
import api from '../services/api.js'

const AuthContext = createContext(null)
export default AuthContext

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem('authToken')))
  const [sessionError, setSessionError] = useState('')
  const [restoreAttempt, setRestoreAttempt] = useState(0)

  useEffect(() => {
    let active = true
    let restoringToken = null
    const handleExpiredSession = () => {
      setUser(null)
      setSessionError('')
      setLoading(false)
    }
    window.addEventListener('auth:expired', handleExpiredSession)
    const handleStorage = (event) => {
      if (event.key !== 'authToken') return
      const nextToken = event.newValue
      if (nextToken === restoringToken) return

      setUser(null)
      setSessionError('')
      setLoading(Boolean(nextToken))
      setRestoreAttempt((attempt) => attempt + 1)
    }
    window.addEventListener('storage', handleStorage)
    const token = localStorage.getItem('authToken')
    restoringToken = token
    if (!token) {
      return () => {
        active = false
        window.removeEventListener('auth:expired', handleExpiredSession)
        window.removeEventListener('storage', handleStorage)
      }
    }

    api.get('/auth/me')
      .then(({ data }) => {
        if (active && localStorage.getItem('authToken') === token) {
          setUser(data.user)
          setSessionError('')
        }
      })
      .catch((error) => {
        if (!active || localStorage.getItem('authToken') !== token) return

        if (error.response?.status === 401) {
          localStorage.removeItem('authToken')
          setUser(null)
          setSessionError('')
        } else {
          setSessionError('We could not verify your session. Check your connection and try again.')
        }
      })
      .finally(() => {
        if (active && localStorage.getItem('authToken') === token) setLoading(false)
      })
    return () => {
      active = false
      window.removeEventListener('auth:expired', handleExpiredSession)
      window.removeEventListener('storage', handleStorage)
    }
  }, [restoreAttempt])

  const login = useCallback(({ token, user: authenticatedUser }) => {
    localStorage.setItem('authToken', token)
    setUser(authenticatedUser)
    setSessionError('')
    setLoading(false)
  }, [])

  const logout = useCallback(() => {
    localStorage.removeItem('authToken')
    setUser(null)
    setSessionError('')
    setLoading(false)
  }, [])

  const retrySession = useCallback(() => {
    if (!localStorage.getItem('authToken')) return
    setSessionError('')
    setLoading(true)
    setRestoreAttempt((attempt) => attempt + 1)
  }, [])

  return (
    <AuthContext.Provider value={{ user, loading, sessionError, retrySession, login, logout }}>
      {children}
    </AuthContext.Provider>
  )
}
