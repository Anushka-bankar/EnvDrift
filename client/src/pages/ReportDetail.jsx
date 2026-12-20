import { Link, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import api from '../services/api'
import useAsync from '../hooks/useAsync'
import { ErrorState, Spinner } from '../components/ui'
import ReportView from '../components/ReportView'

export default function ReportDetail() {
  const { id } = useParams()
  const { data, loading, error, reload } = useAsync(() => api.get(`/reports/${id}`).then((r) => r.data.data.report), [id])
  return (
    <>
      <Link to="/reports" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800"><ArrowLeft className="h-4 w-4" />Analysis history</Link>
      {loading && <Spinner label="Loading report…" />}
      {error && <ErrorState message={error} onRetry={reload} />}
      {data && <ReportView report={data} />}
    </>
  )
}
