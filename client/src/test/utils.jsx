import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ToastProvider } from '../context/ToastContext'
import { AuthContext } from '../context/AuthContext'

export function renderWithProviders(ui, { route = '/', auth = { user: null, loading: false } } = {}) {
  const value = { login: async () => {}, register: async () => {}, logout: async () => {}, setUser: () => {}, ...auth }
  return render(
    <MemoryRouter initialEntries={[route]}>
      <ToastProvider><AuthContext.Provider value={value}>{ui}</AuthContext.Provider></ToastProvider>
    </MemoryRouter>
  )
}
