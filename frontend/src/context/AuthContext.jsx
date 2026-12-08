import { createContext, useCallback, useEffect, useRef, useState } from 'react'
import api from '../services/api.js'

/** @typedef {import('../types').AuthContextValue} AuthContextValue */

const AuthContext = createContext(/** @type {AuthContextValue | null} */ (null))
export default AuthContext

/** @param {{ children: import('react').ReactNode }} props */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(/** @type {import('../types').AuthUser | null} */ (null))
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem('authToken')))
  const [sessionError, setSessionError] = useState('')
  const [restoreAttempt, setRestoreAttempt] = useState(0)
  /** @type {import('react').MutableRefObject<string | null>} */
  const lastKnownTokenRef = useRef(localStorage.getItem('authToken'))

  useEffect(() => {
    let active = true
    const token = localStorage.getItem('authToken')
    lastKnownTokenRef.current = token
    const handleExpiredSession = () => {
      lastKnownTokenRef.current = localStorage.getItem('authToken')
      setUser(null)
      setSessionError('')
      setLoading(false)
    }
    window.addEventListener('auth:expired', handleExpiredSession)
    /** @param {StorageEvent} event */
    const handleStorage = (event) => {
      if (event.key !== 'authToken') return
      const nextToken = event.newValue
      if (nextToken === lastKnownTokenRef.current) return

      lastKnownTokenRef.current = nextToken
      setUser(null)
      setSessionError('')
      setLoading(Boolean(nextToken))
      setRestoreAttempt((attempt) => attempt + 1)
    }
    window.addEventListener('storage', handleStorage)
    if (!token) {
      // Clear stale restore loading before returning from the no-token branch.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLoading(false)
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
          lastKnownTokenRef.current = null
          setUser(null)
          setSessionError('')
          setLoading(false)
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

  /** @type {AuthContextValue['login']} */
  const login = useCallback(({ token, user: authenticatedUser }) => {
    localStorage.setItem('authToken', token)
    lastKnownTokenRef.current = token
    setUser(authenticatedUser)
    setSessionError('')
    setLoading(false)
  }, [])

  const logout = useCallback(() => {
    localStorage.removeItem('authToken')
    lastKnownTokenRef.current = null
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
