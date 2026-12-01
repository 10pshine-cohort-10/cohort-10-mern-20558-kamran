import useAuth from '../../hooks/useAuth.js'
import { useNavigate } from 'react-router-dom'

export default function Dashboard() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  function handleLogout() {
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <main className="dashboard-page">
      <header className="dashboard-header">
        <span className="brand">
          <span className="brand-mark" aria-hidden="true">Q</span>
          <span>Quilspace</span>
        </span>
        <button className="secondary-button" type="button" onClick={handleLogout}>Sign out</button>
      </header>
      <section className="dashboard-content">
        <p className="eyebrow">YOUR WORKSPACE</p>
        <h1>Welcome, {user?.name}</h1>
        <p>Your notes workspace is ready.</p>
      </section>
    </main>
  )
}
