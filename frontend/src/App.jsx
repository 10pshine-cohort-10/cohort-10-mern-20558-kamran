import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import './App.css'
import './styles/notes.css'
import { AuthProvider } from './context/AuthContext.jsx'
import Login from './pages/auth/Login.jsx'
import Signup from './pages/auth/Signup.jsx'
import Dashboard from './pages/notes/Dashboard.jsx'
import RouteErrorBoundary from './components/RouteErrorBoundary.jsx'
import ProtectedRoute, { GuestRoute } from './routes/ProtectedRoute.jsx'

const NoteEditor = lazy(() => import('./pages/notes/NoteEditor.jsx'))

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <RouteErrorBoundary>
          <Routes>
            <Route path="/login" element={<GuestRoute><Login /></GuestRoute>} />
            <Route path="/signup" element={<GuestRoute><Signup /></GuestRoute>} />
            <Route element={<ProtectedRoute />}>
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/notes/new" element={<Suspense fallback={<main className="notes-main" role="status">Opening editor…</main>}><NoteEditor key="new-note" /></Suspense>} />
              <Route path="/notes/:id/edit" element={<Suspense fallback={<main className="notes-main" role="status">Opening editor…</main>}><NoteEditor key="edit-note" /></Suspense>} />
            </Route>
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </RouteErrorBoundary>
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App
