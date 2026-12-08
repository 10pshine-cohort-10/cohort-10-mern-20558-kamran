import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { useContext } from 'react'
import AuthContext, { AuthProvider } from './AuthContext.jsx'
import api from '../services/api.js'

jest.mock('../services/api.js', () => ({
  __esModule: true,
  default: { get: jest.fn() },
}))

const apiMock = jest.mocked(api)
const user = { id: 'user-1', name: 'Taylor Reed', email: 'taylor@example.com' }

function AuthState() {
  const auth = useContext(AuthContext)

  return (
    <>
      <p role="status">{auth.loading ? 'Loading session' : 'Session ready'}</p>
      {auth.user && <p>{auth.user.name}</p>}
      {auth.sessionError && <p role="alert">{auth.sessionError}</p>}
      <button type="button" onClick={() => auth.login({ token: 'login-token', user })}>Login fixture</button>
      <button type="button" onClick={auth.logout}>Logout fixture</button>
      <button type="button" onClick={auth.retrySession}>Retry fixture</button>
    </>
  )
}

function renderProvider() {
  return render(<AuthProvider><AuthState /></AuthProvider>)
}

function deferred() {
  /** @type {(value: Awaited<ReturnType<typeof api.get>>) => void} */
  let resolve = () => {}
  /** @type {(reason: unknown) => void} */
  let reject = () => {}
  const promise = new Promise((resolvePromise, rejectPromise) => {
    resolve = resolvePromise
    reject = rejectPromise
  })
  return { promise, resolve, reject }
}

beforeEach(() => {
  localStorage.clear()
  jest.clearAllMocks()
})

describe('AuthProvider', () => {
  it('starts without a session when there is no stored token and login/logout update storage', async () => {
    renderProvider()

    expect(screen.getByRole('status')).toHaveTextContent('Session ready')
    expect(apiMock.get).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Login fixture' }))
    expect(localStorage.getItem('authToken')).toBe('login-token')
    expect(screen.getByText('Taylor Reed')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Logout fixture' }))
    expect(localStorage.getItem('authToken')).toBeNull()
    expect(screen.queryByText('Taylor Reed')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Retry fixture' }))
    expect(apiMock.get).not.toHaveBeenCalled()
  })

  it('restores a stored session after the current token request succeeds', async () => {
    localStorage.setItem('authToken', 'valid-token')
    apiMock.get.mockResolvedValue({ data: { user } })

    renderProvider()

    expect(screen.getByRole('status')).toHaveTextContent('Loading session')
    expect(await screen.findByText('Taylor Reed')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Session ready'))
    expect(apiMock.get).toHaveBeenCalledWith('/auth/me')
  })

  it('clears a rejected expired token and settles the loading state', async () => {
    localStorage.setItem('authToken', 'expired-token')
    apiMock.get.mockRejectedValue({ response: { status: 401 } })

    renderProvider()

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Session ready'))
    expect(localStorage.getItem('authToken')).toBeNull()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('shows a recoverable error for non-401 failures and retries with the stored token', async () => {
    localStorage.setItem('authToken', 'recoverable-token')
    apiMock.get
      .mockRejectedValueOnce({ response: { status: 503 } })
      .mockResolvedValueOnce({ data: { user } })

    renderProvider()

    expect(await screen.findByRole('alert')).toHaveTextContent('We could not verify your session')
    expect(screen.getByRole('status')).toHaveTextContent('Session ready')
    expect(localStorage.getItem('authToken')).toBe('recoverable-token')

    fireEvent.click(screen.getByRole('button', { name: 'Retry fixture' }))
    expect(screen.getByRole('status')).toHaveTextContent('Loading session')
    expect(await screen.findByText('Taylor Reed')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(apiMock.get).toHaveBeenCalledTimes(2)
  })

  it('ignores events for unrelated or unchanged storage keys and responds to token changes and removal', async () => {
    localStorage.setItem('authToken', 'first-token')
    apiMock.get
      .mockResolvedValueOnce({ data: { user } })
      .mockResolvedValueOnce({ data: { user: { ...user, name: 'New session' } } })

    renderProvider()
    expect(await screen.findByText('Taylor Reed')).toBeInTheDocument()

    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'theme', newValue: 'dark' }))
      window.dispatchEvent(new StorageEvent('storage', { key: 'authToken', newValue: 'first-token' }))
    })
    expect(apiMock.get).toHaveBeenCalledTimes(1)

    localStorage.setItem('authToken', 'second-token')
    act(() => window.dispatchEvent(new StorageEvent('storage', {
      key: 'authToken', oldValue: 'first-token', newValue: 'second-token',
    })))
    expect(await screen.findByText('New session')).toBeInTheDocument()
    expect(apiMock.get).toHaveBeenCalledTimes(2)

    localStorage.removeItem('authToken')
    act(() => window.dispatchEvent(new StorageEvent('storage', {
      key: 'authToken', oldValue: 'second-token', newValue: null,
    })))
    expect(await screen.findByRole('status')).toHaveTextContent('Session ready')
    expect(screen.queryByText('New session')).not.toBeInTheDocument()
    expect(apiMock.get).toHaveBeenCalledTimes(2)
  })

  it('does not apply a stale restoration after the stored token changes', async () => {
    localStorage.setItem('authToken', 'old-token')
    const oldRequest = deferred()
    apiMock.get.mockReturnValueOnce(oldRequest.promise).mockResolvedValueOnce({
      data: { user: { ...user, name: 'Current session' } },
    })

    renderProvider()
    await waitFor(() => expect(apiMock.get).toHaveBeenCalledTimes(1))

    localStorage.setItem('authToken', 'current-token')
    act(() => window.dispatchEvent(new StorageEvent('storage', {
      key: 'authToken', oldValue: 'old-token', newValue: 'current-token',
    })))
    expect(await screen.findByText('Current session')).toBeInTheDocument()

    await act(async () => {
      oldRequest.resolve({ data: { user: { ...user, name: 'Stale session' } } })
      await oldRequest.promise
    })
    expect(screen.getByText('Current session')).toBeInTheDocument()
    expect(screen.queryByText('Stale session')).not.toBeInTheDocument()
  })

  it('clears session state on auth:expired and removes listeners when unmounted', async () => {
    localStorage.setItem('authToken', 'valid-token')
    apiMock.get.mockResolvedValue({ data: { user } })
    const removeListener = jest.spyOn(window, 'removeEventListener')
    const view = renderProvider()

    expect(await screen.findByText('Taylor Reed')).toBeInTheDocument()
    act(() => window.dispatchEvent(new Event('auth:expired')))
    expect(screen.queryByText('Taylor Reed')).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Session ready')

    view.unmount()
    expect(removeListener).toHaveBeenCalledWith('auth:expired', expect.any(Function))
    expect(removeListener).toHaveBeenCalledWith('storage', expect.any(Function))
    removeListener.mockRestore()
  })

  it('ignores a pending restoration after the provider unmounts', async () => {
    localStorage.setItem('authToken', 'pending-token')
    const pendingRequest = deferred()
    apiMock.get.mockReturnValue(pendingRequest.promise)
    const view = renderProvider()
    await waitFor(() => expect(apiMock.get).toHaveBeenCalledTimes(1))

    view.unmount()
    await act(async () => {
      pendingRequest.reject(new Error('late request failure'))
      await pendingRequest.promise.catch(() => {})
    })
  })
})
