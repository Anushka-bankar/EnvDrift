import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Lock, Pencil, Plus, Trash2 } from 'lucide-react'
import api, { errorMessage } from '../services/api'
import useAsync from '../hooks/useAsync'
import { Button, Card, ConfirmDialog, ErrorState, Input, Modal, Mono, PageHeader, Spinner } from '../components/ui'
import ConfigUpload from '../components/ConfigUpload'
import { useToast } from '../context/ToastContext'
import { cap, fmtDate } from '../utils/format'

function EnvironmentCard({ env, onChanged }) {
  const toast = useToast()
  const { data, loading, error, reload } = useAsync(() => api.get(`/environments/${env.id}/configurations`).then((r) => r.data.data), [env.id])
  const [renaming, setRenaming] = useState(false)
  const [name, setName] = useState(env.name)
  const [del, setDel] = useState(false)
  const [busy, setBusy] = useState(false)
  const [last, setLast] = useState(null)

  async function rename() {
    setBusy(true)
    try { await api.put(`/environments/${env.id}`, { name }); toast.success('Environment renamed'); setRenaming(false); onChanged() }
    catch (err) { toast.error(errorMessage(err)) } finally { setBusy(false) }
  }
  async function remove() {
    setBusy(true)
    try { await api.delete(`/environments/${env.id}`); toast.success('Environment deleted'); onChanged() }
    catch (err) { toast.error(errorMessage(err)); setBusy(false) }
  }

  const latest = data?.latest
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between">
        <div><h2 className="text-lg font-semibold">{env.name}</h2><p className="text-xs text-slate-500">{cap(env.type)} environment</p></div>
        <div className="flex gap-1">
          <button onClick={() => setRenaming(true)} aria-label={`Rename ${env.name}`} className="rounded p-1.5 text-slate-400 hover:bg-slate-100"><Pencil className="h-4 w-4" /></button>
          <button onClick={() => setDel(true)} aria-label={`Delete ${env.name}`} className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
        </div>
      </div>

      <div className="mt-4"><ConfigUpload environmentId={env.id} onUploaded={(cfg) => { setLast(cfg); reload(); onChanged(true) }} /></div>

      {last && (last.duplicateKeys.length > 0 || last.warnings.length > 0) && (
        <div className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900" role="status">
          {last.duplicateKeys.map((d) => <p key={d.key}><Mono>{d.key}</Mono> is declared more than once (lines {d.lines.join(', ')}). The last one wins.</p>)}
          {last.warnings.map((w) => <p key={w.line}>Line {w.line}: {w.message}</p>)}
        </div>
      )}

      <div className="mt-5 border-t border-slate-100 pt-4">
        {loading && <Spinner label="Loading configuration…" />}
        {error && <ErrorState message={error} onRetry={reload} />}
        {data && !latest && <p className="text-sm text-slate-500">No configuration uploaded yet.</p>}
        {latest && (
          <>
            <div className="flex items-center justify-between text-sm"><h3 className="font-medium">Current variables <span className="text-slate-400">(v{latest.version}, {latest.keyCount})</span></h3>
              <span className="flex items-center gap-1 text-xs text-slate-500"><Lock className="h-3 w-3" aria-hidden />values not stored</span></div>
            <div className="mt-2 max-h-56 overflow-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 bg-slate-50 text-xs text-slate-500"><tr><th className="px-3 py-1.5 font-medium">Name</th><th className="px-3 py-1.5 font-medium">Type</th><th className="px-3 py-1.5 font-medium">Flags</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {latest.variables.map((v) => (
                    <tr key={v.name}><td className="px-3 py-1.5 font-mono text-xs">{v.name}</td><td className="px-3 py-1.5 text-slate-500">{v.valueType}</td>
                      <td className="px-3 py-1.5 text-xs text-slate-500">{[v.sensitive && 'secret', v.empty && 'empty'].filter(Boolean).join(', ') || '—'}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            {data.configurations.length > 1 && (
              <details className="mt-3 text-sm"><summary className="cursor-pointer font-medium text-slate-700">Configuration history ({data.configurations.length})</summary>
                <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {data.configurations.map((c) => <li key={c.id} className="flex justify-between px-3 py-2 text-xs"><span>v{c.version} · <Mono>{c.fileName}</Mono> · {c.keyCount} variables</span><span className="text-slate-500">{fmtDate(c.createdAt)}</span></li>)}
                </ul></details>
            )}
          </>
        )}
      </div>

      <Modal open={renaming} onClose={() => setRenaming(false)} title="Rename environment"
        footer={<><Button variant="secondary" onClick={() => setRenaming(false)}>Cancel</Button><Button onClick={rename} loading={busy} disabled={name.trim().length < 2}>Save</Button></>}>
        <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} />
      </Modal>
      <ConfirmDialog open={del} onClose={() => setDel(false)} loading={busy} onConfirm={remove} title="Delete environment?"
        message={`This deletes “${env.name}”, its configuration history and every report that involves it.`} />
    </Card>
  )
}

export default function Environments() {
  const { id } = useParams()
  const toast = useToast()
  const { data, loading, error, reload } = useAsync(async () => {
    const [p, e] = await Promise.all([api.get(`/projects/${id}`), api.get(`/projects/${id}/environments`)])
    return { project: p.data.data.project, environments: e.data.data.environments }
  }, [id])

  async function createMissing() {
    try { const r = await api.post(`/projects/${id}/environments`, {}); toast.success(`Created ${r.data.data.environments.length} environment(s)`); reload() }
    catch (err) { toast.error(errorMessage(err)) }
  }

  if (loading) return <Spinner />
  if (error) return <ErrorState message={error} onRetry={reload} />
  const { project, environments } = data
  return (
    <>
      <PageHeader title="Environments" description={<>Configuration files for <Link to={`/projects/${id}`} className="font-medium text-indigo-600">{project.name}</Link>. Each upload creates a new version.</>}
        actions={environments.length < 3 && <Button variant="secondary" onClick={createMissing}><Plus className="h-4 w-4" />Create missing environments</Button>} />
      <div className="grid gap-4 xl:grid-cols-2">
        {environments.map((e) => <EnvironmentCard key={e.id} env={e} onChanged={(soft) => !soft && reload()} />)}
      </div>
      {environments.length === 0 && <Card className="p-8 text-center text-sm text-slate-500">No environments yet. Use “Create missing environments” to add Development, Staging and Production.</Card>}
    </>
  )
}
