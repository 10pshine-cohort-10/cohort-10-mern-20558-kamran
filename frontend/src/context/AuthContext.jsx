import { createContext, useCallback, useEffect, useState } from 'react'
import api from '../services/api.js'

const AuthContext = createContext(null)
export default AuthContext

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem('authToken')))

  useEffect(() => {
    const handleExpiredSession = () => setUser(null)
    window.addEventListener('auth:expired', handleExpiredSession)
    const token = localStorage.getItem('authToken')
    if (!token) {
      return () => window.removeEventListener('auth:expired', handleExpiredSession)
    }

    api.get('/auth/me')
      .then(({ data }) => setUser(data.user))
      .catch(() => {
        localStorage.removeItem('authToken')
        setUser(null)
      })
      .finally(() => setLoading(false))
    return () => window.removeEventListener('auth:expired', handleExpiredSession)
  }, [])

  const login = useCallback(({ token, user: authenticatedUser }) => {
    localStorage.setItem('authToken', token)
    setUser(authenticatedUser)
  }, [])

  const logout = useCallback(() => {
    localStorage.removeItem('authToken')
    setUser(null)
  }, [])

  return (
    <AuthContext.Provider value={{ user, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  )
}
