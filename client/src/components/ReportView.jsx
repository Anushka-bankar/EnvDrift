import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, ChevronDown, Download, FileJson, ScanSearch } from 'lucide-react'
import { Button, Card, Mono, ScoreRing, SeverityBadge, StatusPill, cx } from './ui'
import { SEVERITIES, categoryLabel, fmtDate, severityStyle } from '../utils/format'
import { downloadReport, errorMessage } from '../services/api'
import { useToast } from '../context/ToastContext'

function Stat({ label, value, tone }) {
  return (
    <div className="rounded-lg bg-slate-50 px-4 py-3">
      <p className={cx('text-2xl font-semibold tabular-nums', tone)}>{value}</p>
      <p className="text-xs text-slate-500">{label}</p>
    </div>
  )
}

function Finding({ f }) {
  return (
    <li className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center gap-2">
        <SeverityBadge severity={f.severity} />
        <span className="text-sm font-medium text-slate-900">{f.title}</span>
        <span className="ml-auto font-mono text-xs text-slate-400">{f.id}</span>
      </div>
      <p className="mt-2 text-sm text-slate-600">{f.message}</p>
      {f.recommendation && <p className="mt-2 text-sm text-slate-700"><span className="font-medium">Fix: </span>{f.recommendation}</p>}
      {f.locations?.length > 0 && (
        <p className="mt-2 flex flex-wrap gap-1.5 text-xs text-slate-500">
          {f.locations.slice(0, 6).map((l, i) => <Mono key={i}>{l.file}{l.line ? `:${l.line}` : ''}</Mono>)}
          {f.locations.length > 6 && <span>+{f.locations.length - 6} more</span>}
        </p>
      )}
    </li>
  )
}

export default function ReportView({ report, showScanLink = true }) {
  const toast = useToast()
  const [filter, setFilter] = useState('all')
  const [busy, setBusy] = useState(null)
  const s = report.summary
  const shown = report.findings.filter((f) => filter === 'all' || f.severity === filter)
  const categories = Object.keys(categoryLabel).filter((c) => shown.some((f) => f.category === c))

  async function exportAs(format) {
    setBusy(format)
    try { await downloadReport(report.id, format) } catch (err) { toast.error(errorMessage(err)) } finally { setBusy(null) }
  }

  return (
    <div className="space-y-6">
      <Card className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm text-slate-500">{report.projectName}</p>
            <h2 className="text-xl font-semibold">{report.source.name} <span className="text-slate-400">→</span> {report.target.name}</h2>
            <p className="mt-1 text-xs text-slate-500">
              {fmtDate(report.createdAt)} · {report.source.fileName} (v{report.source.configVersion}) vs {report.target.fileName} (v{report.target.configVersion})
            </p>
          </div>
          <div className="flex gap-2">
            {showScanLink && <Link to={`/scanner?project=${report.project}&env=${report.target.environment}&report=${report.id}`}><Button variant="secondary" size="sm"><ScanSearch className="h-4 w-4" />Add source scan</Button></Link>}
            <Button variant="secondary" size="sm" loading={busy === 'json'} onClick={() => exportAs('json')}><FileJson className="h-4 w-4" />JSON</Button>
            <Button variant="secondary" size="sm" loading={busy === 'pdf'} onClick={() => exportAs('pdf')}><Download className="h-4 w-4" />PDF</Button>
          </div>
        </div>

        <div className="mt-6 flex flex-col items-start gap-6 sm:flex-row sm:items-center">
          <ScoreRing value={report.score.value} status={report.score.status} />
          <div className="flex-1">
            <StatusPill status={report.score.status} />
            <p className="mt-2 text-sm text-slate-700">{report.score.verdict}</p>
          </div>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Issues detected" value={s.issueCount} />
          <Stat label="Critical" value={s.critical} tone={s.critical ? 'text-red-600' : ''} />
          <Stat label="Warnings (high, medium, low)" value={s.warnings} tone={s.warnings ? 'text-amber-600' : ''} />
          <Stat label="Passed checks" value={s.passedChecks} tone="text-emerald-600" />
        </div>

        <details className="group mt-5 rounded-lg border border-slate-200">
          <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-medium">
            How this score was calculated <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden />
          </summary>
          <div className="border-t border-slate-200 px-4 py-3 text-sm text-slate-600">
            <p>The score starts at 100 and each finding subtracts a fixed penalty by severity: {report.score.rules.map((r) => `${r.severity} −${r.penalty}`).join(', ')}. It never goes below 0.</p>
            {report.score.deductions.length === 0 ? <p className="mt-2 font-medium text-emerald-700">No deductions were applied.</p> : (
              <table className="mt-3 w-full text-left text-sm">
                <thead className="text-xs text-slate-500"><tr><th className="py-1 font-medium">Finding</th><th className="py-1 font-medium">Reason</th><th className="py-1 text-right font-medium">Penalty</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {report.score.deductions.map((d) => (
                    <tr key={d.findingId}><td className="py-1.5 font-mono text-xs">{d.findingId}</td><td className="py-1.5">{d.reason}</td><td className="py-1.5 text-right tabular-nums text-red-600">−{d.penalty}</td></tr>
                  ))}
                </tbody>
              </table>
            )}
            <p className="mt-3 text-xs text-slate-500">Informational findings carry no penalty. This is a configuration audit, not a guarantee that the application will deploy successfully.</p>
          </div>
        </details>
      </Card>

      {report.recommendations.length > 0 && (
        <Card className="p-6">
          <h3 className="font-semibold">Recommendations</h3>
          <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-slate-700">{report.recommendations.map((r) => <li key={r}>{r}</li>)}</ol>
        </Card>
      )}

      <section aria-labelledby="findings-h">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 id="findings-h" className="font-semibold">Findings</h3>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by severity">
            {['all', ...SEVERITIES].map((sev) => {
              const n = sev === 'all' ? report.findings.length : s[sev]
              return (
                <button key={sev} onClick={() => setFilter(sev)} aria-pressed={filter === sev}
                  className={cx('rounded-full px-3 py-1 text-xs font-medium capitalize ring-1 ring-inset transition-colors', filter === sev ? 'bg-indigo-600 text-white ring-indigo-600' : (sev === 'all' ? 'bg-white text-slate-600 ring-slate-300' : severityStyle[sev]))}>
                  {sev} {n}
                </button>
              )
            })}
          </div>
        </div>
        {shown.length === 0 ? (
          <Card className="p-8 text-center text-sm text-slate-500">{report.findings.length === 0 ? 'No findings. Everything we checked looks consistent.' : 'No findings match this filter.'}</Card>
        ) : (
          <div className="space-y-5">
            {categories.map((c) => (
              <div key={c}>
                <h4 className="mb-2 text-sm font-medium text-slate-500">{categoryLabel[c]} ({shown.filter((f) => f.category === c).length})</h4>
                <ul className="space-y-2">{shown.filter((f) => f.category === c).map((f) => <Finding key={f.id} f={f} />)}</ul>
              </div>
            ))}
          </div>
        )}
      </section>

      {report.sourceScan?.scannedAt && (
        <Card className="p-6">
          <h3 className="font-semibold">Source scan</h3>
          <p className="mt-1 text-sm text-slate-600">{report.sourceScan.stats.filesScanned} file(s) scanned on {fmtDate(report.sourceScan.scannedAt)}: {report.sourceScan.stats.totalReferences} references to {report.sourceScan.stats.distinctVariables} variables.</p>
          <p className="mt-2 flex flex-wrap gap-1.5">{report.sourceScan.fileNames.map((n) => <Mono key={n}>{n}</Mono>)}</p>
          <details className="mt-3 text-sm text-slate-600"><summary className="cursor-pointer font-medium">Scanner limitations</summary>
            <ul className="mt-2 list-disc space-y-1 pl-5">{report.sourceScan.limitations.map((l) => <li key={l}>{l}</li>)}</ul></details>
        </Card>
      )}

      <Card className="p-6">
        <details>
          <summary className="cursor-pointer font-semibold">Passed checks ({report.passedChecks.length})</summary>
          <ul className="mt-3 grid gap-1.5 text-sm text-slate-600 sm:grid-cols-2">
            {report.passedChecks.map((c) => <li key={c.id} className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden />{c.label}</li>)}
          </ul>
        </details>
      </Card>
    </div>
  )
}
