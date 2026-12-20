import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { vi } from 'vitest'
import AuthForm, { validateAuth } from '../pages/AuthForm'
import { ProtectedRoute } from '../components/ProtectedRoute'
import { renderWithProviders } from './utils'

describe('validateAuth', () => {
  it('validates login and register fields', () => {
    expect(validateAuth({ email: 'bad', password: '' }, 'login')).toEqual({ email: 'Enter a valid email address', password: 'Password is required' })
    expect(Object.keys(validateAuth({ name: 'A', email: 'a@b.co', password: 'short' }, 'register')).sort()).toEqual(['name', 'password'])
    expect(validateAuth({ name: 'Ann', email: 'a@b.co', password: 'longenough1' }, 'register')).toEqual({})
  })
})

describe('login form', () => {
  it('shows validation errors and does not call the API when invalid', async () => {
    const login = vi.fn()
    renderWithProviders(<AuthForm mode="login" />, { auth: { user: null, loading: false, login } })
    await userEvent.type(screen.getByLabelText('Email'), 'not-an-email')
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }))
    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument()
    expect(screen.getByText('Password is required')).toBeInTheDocument()
    expect(login).not.toHaveBeenCalled()
  })

  it('submits valid credentials', async () => {
    const login = vi.fn().mockResolvedValue({})
    renderWithProviders(<AuthForm mode="login" />, { auth: { user: null, loading: false, login } })
    await userEvent.type(screen.getByLabelText('Email'), 'me@example.com')
    await userEvent.type(screen.getByLabelText('Password'), 'Password123')
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }))
    await waitFor(() => expect(login).toHaveBeenCalledWith('me@example.com', 'Password123'))
  })

  it('shows the server error message on failed login', async () => {
    const login = vi.fn().mockRejectedValue({ response: { status: 401, data: { message: 'Invalid email or password' } } })
    renderWithProviders(<AuthForm mode="login" />, { auth: { user: null, loading: false, login } })
    await userEvent.type(screen.getByLabelText('Email'), 'me@example.com')
    await userEvent.type(screen.getByLabelText('Password'), 'wrong')
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password')
  })
})

describe('register form', () => {
  it('requires name and an 8+ character password', async () => {
    const register = vi.fn()
    renderWithProviders(<AuthForm mode="register" />, { auth: { user: null, loading: false, register } })
    await userEvent.type(screen.getByLabelText('Email'), 'me@example.com')
    await userEvent.type(screen.getByLabelText('Password'), 'short')
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByText('Name must be at least 2 characters')).toBeInTheDocument()
    expect(screen.getByText('Password must be at least 8 characters', { selector: '[role=alert]' })).toBeInTheDocument()
    expect(register).not.toHaveBeenCalled()
  })
})

describe('ProtectedRoute', () => {
  const tree = (
    <Routes>
      <Route path="/login" element={<p>login page</p>} />
      <Route element={<ProtectedRoute />}><Route path="/dashboard" element={<p>secret dashboard</p>} /></Route>
    </Routes>
  )
  it('redirects unauthenticated users to /login', () => {
    renderWithProviders(tree, { route: '/dashboard', auth: { user: null, loading: false } })
    expect(screen.getByText('login page')).toBeInTheDocument()
    expect(screen.queryByText('secret dashboard')).not.toBeInTheDocument()
  })
  it('shows a loading indicator while the session is checked', () => {
    renderWithProviders(tree, { route: '/dashboard', auth: { user: null, loading: true } })
    expect(screen.getByText(/Checking your session/)).toBeInTheDocument()
  })
  it('renders the page for authenticated users', () => {
    renderWithProviders(tree, { route: '/dashboard', auth: { user: { name: 'A' }, loading: false } })
    expect(screen.getByText('secret dashboard')).toBeInTheDocument()
  })
})
