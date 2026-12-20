import { useState } from 'react'
import { Link } from 'react-router-dom'
import { FileText, Trash2 } from 'lucide-react'
import api, { errorMessage } from '../services/api'
import useAsync from '../hooks/useAsync'
import { Button, Card, ConfirmDialog, EmptyState, ErrorState, PageHeader, Select, Spinner, StatusPill } from '../components/ui'
import { useToast } from '../context/ToastContext'
import { fmtDate } from '../utils/format'

export default function Reports() {
  const toast = useToast()
  const [filter, setFilter] = useState('')
  const { data, loading, error, reload } = useAsync(async () => {
    const [h, p] = await Promise.all([api.get('/comparisons', { params: { limit: 100 } }), api.get('/projects')])
    return { items: h.data.data.comparisons, projects: p.data.data.projects }
  })
  const [del, setDel] = useState(null)
  const [busy, setBusy] = useState(false)

  async function remove() {
    setBusy(true)
    try { await api.delete(`/comparisons/${del.id}`); toast.success('Report deleted'); setDel(null); reload() }
    catch (err) { toast.error(errorMessage(err)) } finally { setBusy(false) }
  }

  if (loading) return <Spinner />
  if (error) return <ErrorState message={error} onRetry={reload} />
  const items = data.items.filter((c) => !filter || c.project === filter)

  return (
    <>
      <PageHeader title="Analysis history" description="Every comparison you have run. Open one to see the full report."
        actions={data.projects.length > 0 && <div className="w-56"><Select aria-label="Filter by project" value={filter} onChange={(e) => setFilter(e.target.value)}><option value="">All projects</option>{data.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></div>} />
      {items.length === 0 ? (
        <EmptyState icon={FileText} title="No reports yet" action={<Link to="/compare"><Button>Run a comparison</Button></Link>}>Reports appear here after you compare two environments.</EmptyState>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500"><tr>
              {['Project', 'Compared', 'Date', 'Issues', 'Score', 'Status', ''].map((h) => <th key={h} className="px-4 py-2.5 font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium"><Link className="hover:text-indigo-600" to={`/reports/${c.report}`}>{c.projectName}</Link></td>
                  <td className="px-4 py-3 text-slate-600">{c.source.name} → {c.target.name}</td>
                  <td className="px-4 py-3 text-slate-500">{fmtDate(c.createdAt)}</td>
                  <td className="px-4 py-3 tabular-nums">{c.issueCount}</td>
                  <td className="px-4 py-3 font-semibold tabular-nums">{c.score}</td>
                  <td className="px-4 py-3"><StatusPill status={c.status} /></td>
                  <td className="px-4 py-3 text-right"><button onClick={() => setDel(c)} aria-label="Delete report" className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      <ConfirmDialog open={!!del} title="Delete report?" loading={busy} onClose={() => setDel(null)} onConfirm={remove} message="This removes the analysis from your history. You can run the comparison again at any time." />
    </>
  )
}
