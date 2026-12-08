import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import AuthContext from '../../context/AuthContext.jsx'
import api from '../../services/api.js'
import Login from './Login.jsx'
import Signup from './Signup.jsx'

jest.mock('../../services/api.js', () => ({
  __esModule: true,
  default: { post: jest.fn() },
}))

const apiMock = jest.mocked(api)
const user = { id: 'user-1', name: 'Taylor Reed', email: 'taylor@example.com' }

function makeAuth(overrides = {}) {
  return {
    user: null,
    loading: false,
    sessionError: '',
    retrySession: jest.fn(),
    login: jest.fn(),
    logout: jest.fn(),
    ...overrides,
  }
}

function renderAuthPage(path, auth = makeAuth(), state = null) {
  return render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[{ pathname: path, state }] }>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/dashboard" element={<h1>Dashboard route</h1>} />
          <Route path="/private" element={<h1>Private route</h1>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

function fillLogin({ email = 'taylor@example.com', password = 'correct-horse-123' } = {}) {
  fireEvent.change(screen.getByRole('textbox', { name: 'Email' }), { target: { value: email } })
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: password } })
}

function fillSignup({ name = 'Taylor Reed', email = 'taylor@example.com', password = 'correct-horse-123', confirmPassword = password } = {}) {
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: name } })
  fireEvent.change(screen.getByRole('textbox', { name: 'Email' }), { target: { value: email } })
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: password } })
  fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: confirmPassword } })
}

function deferred() {
  /** @type {(value: Awaited<ReturnType<typeof api.post>>) => void} */
  let resolve = () => {}
  const promise = new Promise((resolvePromise) => { resolve = resolvePromise })
  return { promise, resolve }
}

beforeEach(() => {
  jest.clearAllMocks()
})

describe('Login page', () => {
  it('rejects an invalid email and a missing password before calling the API', () => {
    renderAuthPage('/login')
    fillLogin({ email: 'taylor@@example.com' })
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a valid email and your password.')

    fillLogin({ password: '' })
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a valid email and your password.')
    expect(apiMock.post).not.toHaveBeenCalled()
  })

  it('shows the loading and existing-user conditional routes', () => {
    const { rerender } = renderAuthPage('/login', makeAuth({ loading: true }))
    expect(screen.getByRole('status')).toHaveTextContent('Checking your session')

    rerender(
      <AuthContext.Provider value={makeAuth({ user })}>
        <MemoryRouter initialEntries={['/login']}>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/dashboard" element={<h1>Dashboard route</h1>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    )
    expect(screen.getByRole('heading', { name: 'Dashboard route' })).toBeInTheDocument()
  })

  it('submits valid credentials, shows its pending state and follows the default destination', async () => {
    const auth = makeAuth()
    const request = deferred()
    apiMock.post.mockReturnValue(request.promise)
    renderAuthPage('/login', auth)
    fillLogin()
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(screen.getByRole('button', { name: 'Signing in…' })).toBeDisabled()
    expect(apiMock.post).toHaveBeenCalledWith('/auth/login', { email: 'taylor@example.com', password: 'correct-horse-123' })
    await act(async () => {
      request.resolve({ data: { token: 'session-token', user } })
      await request.promise
    })
    expect(auth.login).toHaveBeenCalledWith({ token: 'session-token', user })
    expect(await screen.findByRole('heading', { name: 'Dashboard route' })).toBeInTheDocument()
  })

  it('follows a requested return route after successful login', async () => {
    apiMock.post.mockResolvedValue({ data: { token: 'session-token', user } })
    renderAuthPage('/login', makeAuth(), { from: '/private' })
    fillLogin()
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('heading', { name: 'Private route' })).toBeInTheDocument()
  })

  it.each([
    [{ response: { data: { message: 'Account is locked.' } } }, 'Account is locked.'],
    [{}, 'Unable to sign in. Please try again.'],
  ])('shows the API error or fallback for a failed login', async (failure, message) => {
    apiMock.post.mockRejectedValue(failure)
    renderAuthPage('/login')
    fillLogin()
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled()
  })

  it('renders the session error and notice, and allows session retry', () => {
    const auth = makeAuth({ sessionError: 'Session check failed.', retrySession: jest.fn() })
    renderAuthPage('/login', auth, { notice: 'Your account is ready.' })
    expect(screen.getByRole('alert')).toHaveTextContent('Session check failed.')
    expect(screen.getByRole('status')).toHaveTextContent('Your account is ready.')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(auth.retrySession).toHaveBeenCalledTimes(1)
  })
})

describe('Signup page', () => {
  it.each([
    [{ name: 'T' }, 'Name must be at least 2 characters.'],
    [{ password: 'short', confirmPassword: 'short' }, 'Password must be at least 8 characters.'],
    [{ confirmPassword: 'different-password' }, 'Passwords do not match.'],
  ])('rejects signup values that fail validation', (values, message) => {
    renderAuthPage('/signup')
    fillSignup(values)
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(screen.getByRole('alert')).toHaveTextContent(message)
    expect(apiMock.post).not.toHaveBeenCalled()
  })

  it('rejects a malformed email before calling the API', () => {
    renderAuthPage('/signup')
    fillSignup({ email: 'taylor@localhost' })
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a valid email address.')
    expect(apiMock.post).not.toHaveBeenCalled()
  })

  it('submits valid details, shows its pending state and navigates to Login with a notice', async () => {
    const request = deferred()
    apiMock.post.mockReturnValue(request.promise)
    renderAuthPage('/signup')
    fillSignup()
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))

    expect(screen.getByRole('button', { name: 'Creating account…' })).toBeDisabled()
    expect(apiMock.post).toHaveBeenCalledWith('/auth/register', {
      name: 'Taylor Reed', email: 'taylor@example.com', password: 'correct-horse-123',
    })
    await act(async () => {
      request.resolve({ data: { message: 'Welcome to Quilspace.' } })
      await request.promise
    })
    expect(await screen.findByRole('heading', { name: 'Sign in to Quilspace' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Welcome to Quilspace.')
  })

  it.each([
    [{ response: { data: { message: 'Email is already registered.' } } }, 'Email is already registered.'],
    [{}, 'Unable to create your account. Please try again.'],
  ])('shows the API error or fallback for a failed signup', async (failure, message) => {
    apiMock.post.mockRejectedValue(failure)
    renderAuthPage('/signup')
    fillSignup()
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(screen.getByRole('button', { name: 'Create account' })).toBeEnabled()
  })

  it('renders session loading, existing-user redirect and session retry controls', () => {
    const { rerender } = renderAuthPage('/signup', makeAuth({ loading: true }))
    expect(screen.getByRole('status')).toHaveTextContent('Checking your session')

    const authWithError = makeAuth({ sessionError: 'Session check failed.' })
    rerender(
      <AuthContext.Provider value={authWithError}>
        <MemoryRouter initialEntries={['/signup']}>
          <Routes>
            <Route path="/signup" element={<Signup />} />
            <Route path="/dashboard" element={<h1>Dashboard route</h1>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    )
    expect(screen.getByRole('alert')).toHaveTextContent('Session check failed.')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(authWithError.retrySession).toHaveBeenCalledTimes(1)

    rerender(
      <AuthContext.Provider value={makeAuth({ user })}>
        <MemoryRouter initialEntries={['/signup']}>
          <Routes>
            <Route path="/signup" element={<Signup />} />
            <Route path="/dashboard" element={<h1>Dashboard route</h1>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    )
    expect(screen.getByRole('heading', { name: 'Dashboard route' })).toBeInTheDocument()
  })
})
