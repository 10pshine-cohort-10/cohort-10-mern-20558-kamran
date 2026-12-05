import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import AuthContext from '../../context/AuthContext.jsx'
import api from '../../services/api.js'
import Login from './Login.jsx'
import Signup from './Signup.jsx'

jest.mock('../../services/api.js', () => ({
  __esModule: true,
  default: {
    post: jest.fn(),
  },
}))

const auth = {
  user: null,
  loading: false,
  sessionError: '',
  retrySession: jest.fn(),
  login: jest.fn(),
  logout: jest.fn(),
}

function renderAuthPage(path, page) {
  return render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/login" element={page === 'login' ? <Login /> : <h1>Login route</h1>} />
          <Route path="/signup" element={page === 'signup' ? <Signup /> : <h1>Signup route</h1>} />
          <Route path="/dashboard" element={<h1>Dashboard route</h1>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

beforeEach(() => {
  jest.clearAllMocks()
})

describe('authentication page email validation', () => {
  it('rejects a malformed login email before calling the API', () => {
    renderAuthPage('/login', 'login')
    fireEvent.change(screen.getByRole('textbox', { name: 'Email' }), { target: { value: 'taylor@@example.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'correct-horse-123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Enter a valid email and your password.')
    expect(api.post).not.toHaveBeenCalled()
  })

  it('rejects a malformed signup email before calling the API', () => {
    renderAuthPage('/signup', 'signup')
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Taylor Reed' } })
    fireEvent.change(screen.getByRole('textbox', { name: 'Email' }), { target: { value: 'taylor@localhost' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'correct-horse-123' } })
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'correct-horse-123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Enter a valid email address.')
    expect(api.post).not.toHaveBeenCalled()
  })
})
