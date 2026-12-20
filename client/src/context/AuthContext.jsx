import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import api from '../services/api'

export const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let alive = true
    api.get('/auth/me')
      .then((r) => alive && setUser(r.data.data.user))
      .catch(() => alive && setUser(null))
      .finally(() => alive && setLoading(false))
    const expired = () => setUser(null)
    window.addEventListener('auth:expired', expired)
    return () => { alive = false; window.removeEventListener('auth:expired', expired) }
  }, [])

  const login = useCallback(async (email, password) => {
    const r = await api.post('/auth/login', { email, password })
    setUser(r.data.data.user)
    return r.data.data.user
  }, [])
  const register = useCallback(async (name, email, password) => {
    const r = await api.post('/auth/register', { name, email, password })
    setUser(r.data.data.user)
    return r.data.data.user
  }, [])
  const logout = useCallback(async () => {
    try { await api.post('/auth/logout') } finally { setUser(null) }
  }, [])

  const value = useMemo(() => ({ user, loading, login, register, logout, setUser }), [user, loading, login, register, logout])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
