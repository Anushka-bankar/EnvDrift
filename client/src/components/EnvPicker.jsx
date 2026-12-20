import { useEffect } from 'react'
import { Select } from './ui'
import api from '../services/api'
import useAsync from '../hooks/useAsync'

// Loads the user's projects, and the chosen project's environments (with config availability).
export function useProjects() {
  return useAsync(() => api.get('/projects').then((r) => r.data.data.projects))
}
export function useProjectEnvs(projectId) {
  return useAsync(async () => (projectId ? (await api.get(`/projects/${projectId}`)).data.data.environments : []), [projectId])
}

export function ProjectSelect({ value, onChange, projects }) {
  return (
    <Select label="Project" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Select a project…</option>
      {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
    </Select>
  )
}

export function EnvSelect({ label, value, onChange, envs, exclude }) {
  useEffect(() => { if (value && !envs.some((e) => e.id === value)) onChange('') }, [envs]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Select label={label} value={value} onChange={(e) => onChange(e.target.value)} disabled={envs.length === 0}>
      <option value="">Select an environment…</option>
      {envs.map((e) => <option key={e.id} value={e.id} disabled={!e.latestConfig || e.id === exclude}>{e.name}{e.latestConfig ? ` (v${e.latestConfig.version}, ${e.latestConfig.keyCount} variables)` : ' (no configuration)'}</option>)}
    </Select>
  )
}
