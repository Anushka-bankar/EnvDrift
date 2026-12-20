import { useState } from 'react'
import api, { errorMessage, fieldErrors } from '../services/api'
import { Button, Card, Input, PageHeader } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'

export default function Settings() {
  const { user, setUser } = useAuth()
  const toast = useToast()
  const [name, setName] = useState(user.name)
  const [nameErr, setNameErr] = useState('')
  const [saving, setSaving] = useState(false)
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' })
  const [pwErr, setPwErr] = useState({})
  const [pwBusy, setPwBusy] = useState(false)

  async function saveProfile(e) {
    e.preventDefault()
    if (name.trim().length < 2) return setNameErr('Name must be at least 2 characters')
    setNameErr(''); setSaving(true)
    try { const r = await api.put('/auth/profile', { name: name.trim() }); setUser(r.data.data.user); toast.success('Profile updated') }
    catch (err) { toast.error(errorMessage(err)) } finally { setSaving(false) }
  }
  async function changePassword(e) {
    e.preventDefault()
    const errs = {}
    if (!pw.currentPassword) errs.currentPassword = 'Current password is required'
    if (pw.newPassword.length < 8) errs.newPassword = 'New password must be at least 8 characters'
    setPwErr(errs)
    if (Object.keys(errs).length) return
    setPwBusy(true)
    try { await api.put('/auth/password', pw); toast.success('Password updated'); setPw({ currentPassword: '', newPassword: '' }) }
    catch (err) { const fe = fieldErrors(err); if (Object.keys(fe).length) setPwErr(fe); else setPwErr({ currentPassword: errorMessage(err) }) }
    finally { setPwBusy(false) }
  }

  return (
    <>
      <PageHeader title="Settings" description="Manage your account." />
      <div className="max-w-xl space-y-6">
        <Card className="p-6"><form onSubmit={saveProfile} className="space-y-4" noValidate>
          <h2 className="font-semibold">Profile</h2>
          <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} error={nameErr} />
          <Input label="Email" value={user.email} disabled hint="Your email is used to sign in and can’t be changed." readOnly />
          <Button type="submit" loading={saving}>Save profile</Button>
        </form></Card>
        <Card className="p-6"><form onSubmit={changePassword} className="space-y-4" noValidate>
          <h2 className="font-semibold">Change password</h2>
          <Input label="Current password" type="password" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} error={pwErr.currentPassword} />
          <Input label="New password" type="password" autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} error={pwErr.newPassword} />
          <Button type="submit" loading={pwBusy}>Update password</Button>
        </form></Card>
      </div>
    </>
  )
}
