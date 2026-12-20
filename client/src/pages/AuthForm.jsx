import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import Logo from '../components/Logo'
import { Button, Input } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { errorMessage, fieldErrors } from '../services/api'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function validateAuth({ name, email, password }, mode) {
  const e = {}
  if (mode === 'register' && (name || '').trim().length < 2) e.name = 'Name must be at least 2 characters'
  if (!EMAIL_RE.test((email || '').trim())) e.email = 'Enter a valid email address'
  if (mode === 'register' ? (password || '').length < 8 : !password) e.password = mode === 'register' ? 'Password must be at least 8 characters' : 'Password is required'
  return e
}

export default function AuthForm({ mode }) {
  const isRegister = mode === 'register'
  const { login, register } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const location = useLocation()
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [errors, setErrors] = useState({})
  const [loading, setLoading] = useState(false)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  async function submit(e) {
    e.preventDefault()
    const v = validateAuth(form, mode)
    setErrors(v)
    if (Object.keys(v).length) return
    setLoading(true)
    try {
      if (isRegister) await register(form.name.trim(), form.email.trim(), form.password)
      else await login(form.email.trim(), form.password)
      toast.success(isRegister ? 'Account created' : 'Welcome back')
      navigate(location.state?.from?.pathname || '/dashboard', { replace: true })
    } catch (err) {
      const fe = fieldErrors(err)
      setErrors(Object.keys(fe).length ? fe : { form: errorMessage(err) })
    } finally { setLoading(false) }
  }

  return (
    <div className="grid min-h-screen place-items-center px-4">
      <div className="w-full max-w-sm">
        <Link to="/" className="mb-6 flex items-center justify-center gap-2"><Logo /><span className="text-lg font-semibold">EnvDrift</span></Link>
        <form onSubmit={submit} noValidate className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div>
            <h1 className="text-xl font-semibold">{isRegister ? 'Create your account' : 'Log in'}</h1>
            <p className="mt-1 text-sm text-slate-500">{isRegister ? 'Audit your environments before you deploy.' : 'Pick up where you left off.'}</p>
          </div>
          {errors.form && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{errors.form}</p>}
          {isRegister && <Input label="Name" autoComplete="name" value={form.name} onChange={set('name')} error={errors.name} />}
          <Input label="Email" type="email" autoComplete="email" value={form.email} onChange={set('email')} error={errors.email} />
          <Input label="Password" type="password" autoComplete={isRegister ? 'new-password' : 'current-password'} value={form.password} onChange={set('password')} error={errors.password} hint={isRegister ? 'At least 8 characters' : undefined} />
          <Button type="submit" loading={loading} className="w-full">{isRegister ? 'Create account' : 'Log in'}</Button>
        </form>
        <p className="mt-4 text-center text-sm text-slate-500">
          {isRegister ? <>Already have an account? <Link className="font-medium text-indigo-600" to="/login">Log in</Link></> : <>New to EnvDrift? <Link className="font-medium text-indigo-600" to="/register">Create an account</Link></>}
        </p>
      </div>
    </div>
  )
}
