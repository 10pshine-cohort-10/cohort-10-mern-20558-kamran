import axios from 'axios'

const api = axios.create({ baseURL: '/api' })

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('authToken')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const authorization = error.config?.headers?.get?.('Authorization')
      ?? error.config?.headers?.Authorization
    const currentToken = localStorage.getItem('authToken')

    if (
      error.response?.status === 401
      && !error.config?.url?.endsWith('/auth/login')
      && currentToken
      && authorization === `Bearer ${currentToken}`
    ) {
      localStorage.removeItem('authToken')
      window.dispatchEvent(new Event('auth:expired'))
    }
    return Promise.reject(error)
  },
)

export default api
