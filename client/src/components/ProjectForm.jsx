import { useState } from 'react'
import { Button, Input, Modal, Select, Textarea } from './ui'
import api, { errorMessage, fieldErrors } from '../services/api'
import { useToast } from '../context/ToastContext'

export default function ProjectForm({ open, onClose, project, onSaved }) {
  const toast = useToast()
  const [form, setForm] = useState({ name: project?.name || '', description: project?.description || '', type: project?.type || 'fullstack' })
  const [errors, setErrors] = useState({})
  const [loading, setLoading] = useState(false)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  async function submit(e) {
    e.preventDefault()
    if (form.name.trim().length < 2) return setErrors({ name: 'Project name must be at least 2 characters' })
    setErrors({}); setLoading(true)
    try {
      const body = { ...form, name: form.name.trim() }
      const res = project ? await api.put(`/projects/${project.id}`, body) : await api.post('/projects', body)
      toast.success(project ? 'Project updated' : 'Project created')
      onSaved(res.data.data.project)
    } catch (err) {
      const fe = fieldErrors(err)
      if (Object.keys(fe).length) setErrors(fe)
      else if (err.response?.status === 409) setErrors({ name: 'You already have a project with this name' })
      else toast.error(errorMessage(err))
    } finally { setLoading(false) }
  }

  return (
    <Modal open={open} onClose={onClose} title={project ? 'Edit project' : 'New project'}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="project-form" loading={loading}>{project ? 'Save changes' : 'Create project'}</Button></>}>
      <form id="project-form" onSubmit={submit} className="space-y-4" noValidate>
        <Input label="Project name" value={form.name} onChange={set('name')} error={errors.name} autoFocus />
        <Textarea label="Description" rows={3} value={form.description} onChange={set('description')} error={errors.description} placeholder="What does this application do?" />
        <Select label="Project type" value={form.type} onChange={set('type')}>
          <option value="fullstack">Full-stack web app</option><option value="web">Frontend / web</option><option value="api">API / backend</option><option value="mobile">Mobile backend</option><option value="other">Other</option>
        </Select>
        {!project && <p className="text-xs text-slate-500">Development, Staging and Production environments are created automatically.</p>}
      </form>
    </Modal>
  )
}
