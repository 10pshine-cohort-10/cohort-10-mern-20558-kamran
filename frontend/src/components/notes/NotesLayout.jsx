import { FileText, LogOut, NotebookPen, Plus } from 'lucide-react'
import { NavLink, useNavigate } from 'react-router-dom'
import useAuth from '../../hooks/useAuth.js'

function getInitials(name = '') {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()
}

/** @param {{ children: import('react').ReactNode }} props */
export default function NotesLayout({ children }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  function handleLogout() {
    logout()
    void navigate('/login', { replace: true })
  }

  return (
    <div className="notes-app">
      <aside className="notes-sidebar" aria-label="Workspace navigation">
        <NavLink className="notes-brand" to="/dashboard" aria-label="Quilspace notes">
          <span className="brand-mark" aria-hidden="true"><NotebookPen size={20} strokeWidth={1.8} /></span>
          <span>Quilspace</span>
        </NavLink>

        <nav className="notes-navigation" aria-label="Notes">
          <NavLink
            className={({ isActive }) => `notes-nav-link${isActive ? ' is-active' : ''}`}
            to="/dashboard"
            end
          >
            <FileText size={18} strokeWidth={1.8} aria-hidden="true" />
            <span>All notes</span>
          </NavLink>
          <NavLink className="new-note-link" to="/notes/new">
            <Plus size={18} strokeWidth={2} aria-hidden="true" />
            <span>New note</span>
          </NavLink>
        </nav>

        <div className="sidebar-profile">
          <span className="profile-avatar" aria-hidden="true">{getInitials(user?.name)}</span>
          <span className="profile-details">
            <span className="profile-name">{user?.name}</span>
            <span className="profile-email">{user?.email}</span>
          </span>
          <button className="logout-button" type="button" onClick={handleLogout} aria-label="Sign out">
            <LogOut size={18} strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>
      </aside>

      {children}
    </div>
  )
}
