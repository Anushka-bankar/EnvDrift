import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { FileCode2, ScanSearch, X } from 'lucide-react'
import api, { errorMessage } from '../services/api'
import useAsync from '../hooks/useAsync'
import { Button, Card, ErrorState, Input, Mono, PageHeader, Select, Spinner, Textarea, cx } from '../components/ui'
import { EnvSelect, ProjectSelect, useProjectEnvs, useProjects } from '../components/EnvPicker'
import { isAllowedSourceName, SOURCE_EXTS, SOURCE_MAX_BYTES } from '../utils/files'
import { fmtDate } from '../utils/format'
import { useToast } from '../context/ToastContext'

function Locations({ list }) {
  return <span className="flex flex-wrap gap-1">{list.slice(0, 5).map((l, i) => <Mono key={i}>{l.file}:{l.line}</Mono>)}{list.length > 5 && <span className="text-xs text-slate-500">+{list.length - 5}</span>}</span>
}

export default function Scanner() {
  const toast = useToast()
  const [params] = useSearchParams()
  const [projectId, setProjectId] = useState(params.get('project') || '')
  const [envId, setEnvId] = useState(params.get('env') || '')
  const [reportId, setReportId] = useState(params.get('report') || '')
  const [files, setFiles] = useState([])
  const [paste, setPaste] = useState({ fileName: 'snippet.js', code: '' })
  const [error, setError] = useState('')
  const [running, setRunning] = useState(false)
  const [result, setResult] = useState(null)
  const projects = useProjects()
  const envs = useProjectEnvs(projectId)
  const reports = useAsync(async () => {
    if (!projectId) return []
    const r = await api.get('/comparisons', { params: { projectId, limit: 100 } })
    return r.data.data.comparisons
  }, [projectId])

  function addFiles(list) {
    const next = [...files]
    for (const f of list) {
      if (!isAllowedSourceName(f.name)) return setError(`${f.name}: unsupported file type. Supported: ${SOURCE_EXTS.join(', ')}`)
      if (f.size > SOURCE_MAX_BYTES) return setError(`${f.name} is larger than 512 KB`)
      next.push(f)
    }
    if (next.length > 25) return setError('You can scan at most 25 files at once')
    setError(''); setFiles(next)
  }
  function addPasted() {
    if (!isAllowedSourceName(paste.fileName)) return setError(`File name must end in ${SOURCE_EXTS.join(', ')}`)
    if (!paste.code.trim()) return setError('Paste some code first')
    addFiles([new File([paste.code], paste.fileName)])
    setPaste((p) => ({ ...p, code: '' }))
  }

  async function run() {
    setRunning(true); setResult(null); setError('')
    try {
      const fd = new FormData()
      fd.append('environmentId', envId)
      if (reportId) fd.append('reportId', reportId)
      files.forEach((f) => fd.append('files', f))
      const res = await api.post('/scanner/analyze', fd)
      setResult(res.data.data)
      toast.success(reportId ? 'Scan added to the report' : 'Scan complete')
    } catch (err) { setError(errorMessage(err)) } finally { setRunning(false) }
  }

  if (projects.loading) return <Spinner />
  if (projects.error) return <ErrorState message={projects.error} onRetry={projects.reload} />

  const scan = result?.scan
  const attachable = (reports.data || []).filter((c) => c.target.environment === envId)
  return (
    <>
      <PageHeader title="Source scanner" description="Find the environment variables your code uses and compare them with an environment’s configuration. Code is parsed, never executed, and is not stored." />
      <Card className="p-5">
        <div className="grid gap-4 md:grid-cols-3">
          <ProjectSelect value={projectId} onChange={(v) => { setProjectId(v); setEnvId(''); setReportId(''); setResult(null) }} projects={projects.data} />
          <EnvSelect label="Environment to check against" value={envId} onChange={(v) => { setEnvId(v); setReportId('') }} envs={envs.data || []} />
          <Select label="Add findings to a report (optional)" value={reportId} onChange={(e) => setReportId(e.target.value)} disabled={!envId}>
            <option value="">Don’t attach — just show results</option>
            {attachable.map((c) => <option key={c.id} value={c.report}>{c.source.name} → {c.target.name}, {fmtDate(c.createdAt)}</option>)}
          </Select>
        </div>

        <div className="mt-5 grid gap-5 md:grid-cols-2">
          <div>
            <label className="flex cursor-pointer flex-col items-center rounded-xl border-2 border-dashed border-slate-300 px-4 py-6 text-center text-sm hover:bg-slate-50">
              <FileCode2 className="h-5 w-5 text-slate-400" aria-hidden /><span className="mt-2 font-medium text-slate-700">Choose source files</span>
              <span className="text-xs text-slate-500">{SOURCE_EXTS.join(' ')} · up to 25 files, 512 KB each</span>
              <input type="file" multiple className="sr-only" aria-label="Source files" onChange={(e) => { addFiles([...e.target.files]); e.target.value = '' }} />
            </label>
            {files.length > 0 && (
              <ul className="mt-3 divide-y divide-slate-100 rounded-lg border border-slate-200 text-sm">
                {files.map((f, i) => <li key={i} className="flex items-center justify-between px-3 py-1.5"><Mono>{f.name}</Mono>
                  <button onClick={() => setFiles(files.filter((_, j) => j !== i))} aria-label={`Remove ${f.name}`} className="text-slate-400 hover:text-red-600"><X className="h-4 w-4" /></button></li>)}
              </ul>
            )}
          </div>
          <div className="space-y-2">
            <Input label="Or paste code — file name" value={paste.fileName} onChange={(e) => setPaste((p) => ({ ...p, fileName: e.target.value }))} />
            <Textarea rows={4} aria-label="Pasted code" className="font-mono text-xs" placeholder="const url = process.env.DATABASE_URL" value={paste.code} onChange={(e) => setPaste((p) => ({ ...p, code: e.target.value }))} />
            <Button variant="secondary" size="sm" onClick={addPasted}>Add pasted code</Button>
          </div>
        </div>

        {error && <p role="alert" className="mt-3 text-sm font-medium text-red-600">{error}</p>}
        <div className="mt-4 flex justify-end"><Button onClick={run} loading={running} disabled={!envId || files.length === 0}><ScanSearch className="h-4 w-4" />Scan {files.length || ''} file{files.length === 1 ? '' : 's'}</Button></div>
      </Card>

      {scan && (
        <div className="mt-6 space-y-4">
          <Card className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-semibold">Results against {result.environment.name} (v{result.environment.configVersion})</h2>
              {result.report && <Link to={`/reports/${result.report.id}`} className="text-sm font-medium text-indigo-600">Open updated report (score {result.report.score.value})</Link>}
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-center sm:grid-cols-5">
              {[['Files scanned', scan.stats.filesScanned], ['References', scan.stats.totalReferences], ['Variables', scan.stats.distinctVariables], ['Missing from config', scan.missing.length], ['Unreferenced config', scan.unused.length]].map(([l, v]) => (
                <div key={l} className="rounded-lg bg-slate-50 px-3 py-2"><dd className={cx('text-xl font-semibold tabular-nums', l === 'Missing from config' && v ? 'text-red-600' : '')}>{v}</dd><dt className="text-xs text-slate-500">{l}</dt></div>
              ))}
            </dl>
          </Card>

          <Card className="p-5"><h3 className="font-semibold">Used in code but missing from configuration</h3>
            {scan.missing.length === 0 ? <p className="mt-2 text-sm text-emerald-700">Every variable referenced in the scanned files is defined.</p> : (
              <ul className="mt-3 divide-y divide-slate-100 text-sm">{scan.missing.map((m) => <li key={m.name} className="flex flex-wrap items-center justify-between gap-2 py-2"><span><Mono>{m.name}</Mono> <span className="text-xs text-slate-500">{m.count}×</span></span><Locations list={m.locations} /></li>)}</ul>)}
          </Card>

          <div className="grid gap-4 md:grid-cols-2">
            <Card className="p-5"><h3 className="font-semibold">Configured but not referenced</h3>
              {scan.cannotConfirmUnused && <p className="mt-1 text-xs text-amber-700">Dynamic access or unparsable files mean some of these may actually be used.</p>}
              {scan.unused.length === 0 ? <p className="mt-2 text-sm text-slate-500">None.</p> : <p className="mt-3 flex flex-wrap gap-1.5">{scan.unused.map((n) => <Mono key={n}>{n}</Mono>)}</p>}</Card>
            <Card className="p-5"><h3 className="font-semibold">Referenced more than once</h3>
              {scan.repeated.length === 0 ? <p className="mt-2 text-sm text-slate-500">None.</p> : <ul className="mt-3 space-y-1 text-sm">{scan.repeated.map((r) => <li key={r.name}><Mono>{r.name}</Mono> <span className="text-slate-500">{r.count} references</span></li>)}</ul>}</Card>
          </div>

          {(scan.unresolved.length > 0 || scan.failedFiles.length > 0) && (
            <Card className="p-5"><h3 className="font-semibold">Could not be resolved</h3>
              <ul className="mt-3 space-y-2 text-sm text-slate-600">
                {scan.unresolved.map((u, i) => <li key={i}><Mono>{u.file}:{u.line}</Mono> {u.reason}</li>)}
                {scan.failedFiles.map((f) => <li key={f.file}><Mono>{f.file}</Mono> {f.error}</li>)}
              </ul></Card>
          )}

          <Card className="p-5"><details><summary className="cursor-pointer font-semibold">Scanner limitations</summary>
            <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-slate-600">{scan.limitations.map((l) => <li key={l}>{l}</li>)}</ul></details></Card>
        </div>
      )}
    </>
  )
}
