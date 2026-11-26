import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

import { ApiError, api, getToken, setToken, type User } from './api'

type Status = 'loading' | 'signed-out' | 'signed-in'

interface AuthValue {
  user: User | null
  status: Status
  signIn: (email: string, password: string) => Promise<void>
  signOut: () => void
}

const AuthContext = createContext<AuthValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [status, setStatus] = useState<Status>(getToken() ? 'loading' : 'signed-out')

  useEffect(() => {
    if (!getToken()) return
    const controller = new AbortController()
    api
      .me(controller.signal)
      .then((me) => {
        setUser(me)
        setStatus('signed-in')
      })
      .catch((error) => {
        if (error instanceof DOMException && error.name === 'AbortError') return
        setToken(null)
        setUser(null)
        setStatus('signed-out')
      })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    const onExpired = () => {
      setUser(null)
      setStatus('signed-out')
    }
    window.addEventListener('auth:expired', onExpired)
    return () => window.removeEventListener('auth:expired', onExpired)
  }, [])

  const signIn = useCallback(async (email: string, password: string) => {
    const result = await api.login(email, password)
    setToken(result.access_token)
    setUser(result.user)
    setStatus('signed-in')
  }, [])

  const signOut = useCallback(() => {
    setToken(null)
    setUser(null)
    setStatus('signed-out')
  }, [])

  const value = useMemo(() => ({ user, status, signIn, signOut }), [user, status, signIn, signOut])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}

export function useApiData<T>(load: (signal: AbortSignal) => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError(null)
    load(controller.signal)
      .then((result) => {
        setData(result)
        setLoading(false)
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return
        setError(err instanceof ApiError ? err.message : 'Something went wrong loading this page.')
        setLoading(false)
      })
    return () => controller.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, reloadKey])

  return { data, error, loading, reload: () => setReloadKey((key) => key + 1), setData }
}
