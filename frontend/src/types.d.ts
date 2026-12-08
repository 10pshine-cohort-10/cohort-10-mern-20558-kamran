export interface Note {
  _id: string
  title: string
  content: string | null
  updatedAt: string
}

export interface AuthUser {
  id: string
  name: string
  email: string
}

export interface AuthContextValue {
  user: AuthUser | null
  loading: boolean
  sessionError: string
  retrySession: () => void
  login: (session: { token: string; user: AuthUser }) => void
  logout: () => void
}
