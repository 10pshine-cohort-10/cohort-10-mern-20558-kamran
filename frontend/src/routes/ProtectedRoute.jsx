import { Navigate, Outlet, useLocation } from 'react-router-dom'
import useAuth from '../hooks/useAuth.js'

export function GuestRoute({ children }) {
  const { user, loading } = useAuth()
  if (loading) return <main className="auth-page"><p role="status">Checking your session…</p></main>
  return user ? <Navigate to="/dashboard" replace /> : children
}

export default function ProtectedRoute() {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <main className="auth-page"><p role="status">Checking your session…</p></main>
  return user ? <Outlet /> : <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}${location.hash}` }} />
}
