import { useState } from 'react'
import { Link } from 'react-router-dom'
import { FolderKanban, Pencil, Plus, Trash2 } from 'lucide-react'
import api, { errorMessage } from '../services/api'
import useAsync from '../hooks/useAsync'
import { Button, Card, ConfirmDialog, EmptyState, ErrorState, PageHeader, Skeleton, StatusPill } from '../components/ui'
import ProjectForm from '../components/ProjectForm'
import { useToast } from '../context/ToastContext'
import { cap, fmtDate } from '../utils/format'

export default function Projects() {
  const toast = useToast()
  const { data, loading, error, reload } = useAsync(() => api.get('/projects').then((r) => r.data.data.projects))
  const [form, setForm] = useState(null) // null | {} | project
  const [del, setDel] = useState(null)
  const [deleting, setDeleting] = useState(false)

  async function confirmDelete() {
    setDeleting(true)
    try { await api.delete(`/projects/${del.id}`); toast.success('Project deleted'); setDel(null); reload() }
    catch (err) { toast.error(errorMessage(err)) } finally { setDeleting(false) }
  }

  return (
    <>
      <PageHeader title="Projects" description="Each project groups the environments of one application."
        actions={<Button onClick={() => setForm({})}><Plus className="h-4 w-4" />New project</Button>} />
      {error && <ErrorState message={error} onRetry={reload} />}
      {loading && <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-40" />)}</div>}
      {data && data.length === 0 && (
        <EmptyState icon={FolderKanban} title="No projects yet" action={<Button onClick={() => setForm({})}><Plus className="h-4 w-4" />Create a project</Button>}>
          Create a project, then upload an environment file for each stage you deploy to.
        </EmptyState>
      )}
      {data && data.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.map((p) => (
            <Card key={p.id} className="flex flex-col p-5">
              <div className="flex items-start justify-between gap-2">
                <Link to={`/projects/${p.id}`} className="text-base font-semibold text-slate-900 hover:text-indigo-600">{p.name}</Link>
                <div className="flex gap-1">
                  <button onClick={() => setForm(p)} aria-label={`Edit ${p.name}`} className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><Pencil className="h-4 w-4" /></button>
                  <button onClick={() => setDel(p)} aria-label={`Delete ${p.name}`} className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                </div>
              </div>
              <p className="mt-1 line-clamp-2 min-h-10 text-sm text-slate-500">{p.description || 'No description'}</p>
              <dl className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                <div><dt className="sr-only">Type</dt><dd>{cap(p.type)} · {p.environmentCount} environments</dd><dd className="mt-0.5">Created {fmtDate(p.createdAt)}</dd></div>
                {p.lastAnalysis ? <div className="text-right"><StatusPill status={p.lastAnalysis.status} /><p className="mt-1 tabular-nums">Score {p.lastAnalysis.score}</p></div> : <span>Not analysed</span>}
              </dl>
            </Card>
          ))}
        </div>
      )}
      {form && <ProjectForm key={form.id || 'new'} open project={form.id ? form : null} onClose={() => setForm(null)} onSaved={() => { setForm(null); reload() }} />}
      <ConfirmDialog open={!!del} title="Delete project?" loading={deleting} onClose={() => setDel(null)} onConfirm={confirmDelete}
        message={`This permanently deletes “${del?.name}”, its environments, configuration history and reports.`} />
    </>
  )
}
