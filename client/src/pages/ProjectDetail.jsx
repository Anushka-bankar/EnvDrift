import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { GitCompareArrows, Layers, Pencil, ScanSearch, Upload } from 'lucide-react'
import api, { errorMessage } from '../services/api'
import useAsync from '../hooks/useAsync'
import { Button, Card, ErrorState, Mono, PageHeader, Spinner, StatusPill, Textarea } from '../components/ui'
import ProjectForm from '../components/ProjectForm'
import { useToast } from '../context/ToastContext'
import { cap, fmtDate, parseList } from '../utils/format'

function RulesEditor({ project, onSaved }) {
  const toast = useToast()
  const [vals, setVals] = useState({ required: project.rules.required.join('\n'), consistent: project.rules.consistent.join('\n'), environmentSpecific: project.rules.environmentSpecific.join('\n') })
  const [saving, setSaving] = useState(false)
  const set = (k) => (e) => setVals((v) => ({ ...v, [k]: e.target.value }))

  async function save() {
    setSaving(true)
    try {
      await api.put(`/projects/${project.id}`, { rules: { required: parseList(vals.required), consistent: parseList(vals.consistent), environmentSpecific: parseList(vals.environmentSpecific) } })
      toast.success('Rules saved'); onSaved()
    } catch (err) { toast.error(errorMessage(err)) } finally { setSaving(false) }
  }
  return (
    <Card className="p-6">
      <h2 className="font-semibold">Comparison rules</h2>
      <p className="mt-1 text-sm text-slate-500">Tell EnvDrift which variables matter. Different values across environments are normal, so only variables you list as “same everywhere” are flagged when they differ. One name per line.</p>
      <div className="mt-4 grid gap-4 md:grid-cols-3">
        <Textarea label="Required" rows={5} className="font-mono text-xs" value={vals.required} onChange={set('required')} hint="Must exist and be non-empty in the target." />
        <Textarea label="Same everywhere" rows={5} className="font-mono text-xs" value={vals.consistent} onChange={set('consistent')} hint="Value must match across environments." />
        <Textarea label="Environment-specific" rows={5} className="font-mono text-xs" value={vals.environmentSpecific} onChange={set('environmentSpecific')} hint="Expected to differ; never penalised." />
      </div>
      <div className="mt-4 flex justify-end"><Button onClick={save} loading={saving}>Save rules</Button></div>
    </Card>
  )
}

export default function ProjectDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { data, loading, error, reload } = useAsync(() => api.get(`/projects/${id}`).then((r) => r.data.data), [id])
  const [editing, setEditing] = useState(false)

  if (loading) return <Spinner />
  if (error) return <ErrorState message={error} onRetry={reload} />
  const { project, environments, recentComparisons } = data

  return (
    <>
      <PageHeader title={project.name} description={project.description || `${cap(project.type)} project`}
        actions={<>
          <Button variant="secondary" onClick={() => setEditing(true)}><Pencil className="h-4 w-4" />Edit</Button>
          <Link to={`/projects/${id}/environments`}><Button variant="secondary"><Layers className="h-4 w-4" />Environments</Button></Link>
          <Link to={`/compare?project=${id}`}><Button><GitCompareArrows className="h-4 w-4" />Compare</Button></Link>
        </>} />

      <div className="grid gap-4 md:grid-cols-3">
        {environments.map((e) => (
          <Card key={e.id} className="p-5">
            <div className="flex items-center justify-between"><h2 className="font-semibold">{e.name}</h2><span className="text-xs text-slate-500">{cap(e.type)}</span></div>
            {e.latestConfig ? (
              <dl className="mt-3 space-y-1 text-sm text-slate-600">
                <div className="flex justify-between"><dt>File</dt><dd><Mono>{e.latestConfig.fileName}</Mono></dd></div>
                <div className="flex justify-between"><dt>Variables</dt><dd className="tabular-nums">{e.latestConfig.keyCount}</dd></div>
                <div className="flex justify-between"><dt>Version</dt><dd className="tabular-nums">v{e.latestConfig.version}</dd></div>
                <div className="flex justify-between"><dt>Updated</dt><dd>{fmtDate(e.latestConfig.uploadedAt)}</dd></div>
              </dl>
            ) : <p className="mt-3 text-sm text-slate-500">No configuration uploaded yet.</p>}
            <Link to={`/projects/${id}/environments`} className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600"><Upload className="h-4 w-4" />{e.latestConfig ? 'Upload new version' : 'Upload configuration'}</Link>
          </Card>
        ))}
        {environments.length === 0 && <Card className="p-5 text-sm text-slate-500 md:col-span-3">This project has no environments. <Link to={`/projects/${id}/environments`} className="font-medium text-indigo-600">Create them</Link>.</Card>}
      </div>

      <div className="mt-6 space-y-6">
        <RulesEditor key={JSON.stringify(project.rules)} project={project} onSaved={reload} />
        <Card>
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4"><h2 className="font-semibold">Analysis history</h2>
            <Link to={`/scanner?project=${id}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600"><ScanSearch className="h-4 w-4" />Scan source</Link></div>
          {recentComparisons.length === 0 ? <p className="p-8 text-center text-sm text-slate-500">No comparisons yet. Upload two environment files and compare them.</p> : (
            <ul className="divide-y divide-slate-100">{recentComparisons.map((c) => (
              <li key={c.id}><Link to={`/reports/${c.report}`} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm hover:bg-slate-50">
                <span>{c.source.name} → {c.target.name}</span><span className="ml-auto text-slate-500">{fmtDate(c.createdAt)}</span><span className="w-12 text-right tabular-nums text-slate-500">{c.issueCount} issues</span><span className="w-8 text-right font-semibold tabular-nums">{c.score}</span><StatusPill status={c.status} />
              </Link></li>))}</ul>
          )}
        </Card>
      </div>
      {editing && <ProjectForm open project={project} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); reload() }} />}
    </>
  )
}
