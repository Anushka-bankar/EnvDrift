import { Link } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { AlertOctagon, AlertTriangle, FolderKanban, GitCompareArrows, Layers, Plus } from 'lucide-react'
import api from '../services/api'
import useAsync from '../hooks/useAsync'
import { Button, Card, EmptyState, ErrorState, PageHeader, Skeleton, StatusPill } from '../components/ui'
import { fmtDate, fmtDay, severityHex, statusMeta } from '../utils/format'

function StatCard({ icon: Icon, label, value, tone = 'text-slate-900' }) {
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between"><p className="text-sm text-slate-500">{label}</p><Icon className="h-4 w-4 text-slate-400" aria-hidden /></div>
      <p className={`mt-2 text-3xl font-semibold tabular-nums ${tone}`}>{value}</p>
    </Card>
  )
}

export default function Dashboard() {
  const { data, loading, error, reload } = useAsync(() => api.get('/dashboard/stats').then((r) => r.data.data))

  if (error) return <><PageHeader title="Dashboard" /><ErrorState message={error} onRetry={reload} /></>
  if (loading || !data) {
    return (
      <>
        <PageHeader title="Dashboard" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5" aria-busy="true">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-24" />)}</div>
        <div className="mt-6 grid gap-4 lg:grid-cols-3"><Skeleton className="h-64" /><Skeleton className="h-64" /><Skeleton className="h-64" /></div>
      </>
    )
  }

  const { totals, issues, readiness, severityDistribution, scoreTrend, recentActivity } = data
  const pie = Object.entries(readiness).map(([k, v]) => ({ name: statusMeta[k].label, value: v, color: statusMeta[k].color })).filter((d) => d.value > 0)

  if (totals.projects === 0) {
    return (
      <>
        <PageHeader title="Dashboard" />
        <EmptyState icon={FolderKanban} title="Create your first project"
          action={<Link to="/projects"><Button><Plus className="h-4 w-4" />New project</Button></Link>}>
          A project holds your development, staging and production environments. Upload their configuration files and EnvDrift will audit them.
        </EmptyState>
      </>
    )
  }

  return (
    <>
      <PageHeader title="Dashboard" description="Current state across your projects, based on the latest analysis of each environment."
        actions={<Link to="/compare"><Button><GitCompareArrows className="h-4 w-4" />New comparison</Button></Link>} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard icon={FolderKanban} label="Projects" value={totals.projects} />
        <StatCard icon={Layers} label="Environments" value={totals.environments} />
        <StatCard icon={GitCompareArrows} label="Comparisons" value={totals.comparisons} />
        <StatCard icon={AlertOctagon} label="Critical issues" value={issues.critical} tone={issues.critical ? 'text-red-600' : undefined} />
        <StatCard icon={AlertTriangle} label="Warnings" value={issues.warnings} tone={issues.warnings ? 'text-amber-600' : undefined} />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <Card className="p-5">
          <h2 className="font-semibold">Deployment readiness</h2>
          <p className="text-xs text-slate-500">Latest analysis per target environment</p>
          {pie.length === 0 ? <p className="py-16 text-center text-sm text-slate-500">Run a comparison to see readiness.</p> : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart><Pie data={pie} dataKey="value" nameKey="name" innerRadius={50} outerRadius={80} paddingAngle={2}>{pie.map((d) => <Cell key={d.name} fill={d.color} />)}</Pie><Tooltip /></PieChart>
              </ResponsiveContainer>
            </div>
          )}
          <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">{pie.map((d) => <li key={d.name} className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: d.color }} />{d.name} {d.value}</li>)}</ul>
        </Card>

        <Card className="p-5">
          <h2 className="font-semibold">Issues by severity</h2>
          <p className="text-xs text-slate-500">Latest analysis per target environment</p>
          <div className="mt-2 h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={severityDistribution}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="severity" tick={{ fontSize: 12 }} /><YAxis allowDecimals={false} tick={{ fontSize: 12 }} /><Tooltip />
                <Bar dataKey="count" radius={[4, 4, 0, 0]}>{severityDistribution.map((d) => <Cell key={d.severity} fill={severityHex[d.severity]} />)}</Bar></BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <h2 className="font-semibold">Score trend</h2>
          <p className="text-xs text-slate-500">Last {scoreTrend.length} comparisons</p>
          {scoreTrend.length === 0 ? <p className="py-16 text-center text-sm text-slate-500">No comparisons yet.</p> : (
            <div className="mt-2 h-56">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={scoreTrend.map((t) => ({ ...t, day: fmtDay(t.date) }))}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="day" tick={{ fontSize: 12 }} /><YAxis domain={[0, 100]} tick={{ fontSize: 12 }} /><Tooltip />
                  <Line type="monotone" dataKey="score" stroke="#4f46e5" strokeWidth={2} dot={{ r: 3 }} /></LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>

      <Card className="mt-6">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4"><h2 className="font-semibold">Recent analysis activity</h2><Link to="/reports" className="text-sm font-medium text-indigo-600">View all</Link></div>
        {recentActivity.length === 0 ? <p className="p-8 text-center text-sm text-slate-500">Nothing yet. Compare two environments to see activity here.</p> : (
          <ul className="divide-y divide-slate-100">
            {recentActivity.map((a) => (
              <li key={a.id}><Link to={`/reports/${a.report}`} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm hover:bg-slate-50">
                <span className="font-medium">{a.projectName}</span><span className="text-slate-500">{a.source.name} → {a.target.name}</span>
                <span className="ml-auto text-slate-500">{fmtDate(a.createdAt)}</span><span className="w-10 text-right font-semibold tabular-nums">{a.score}</span><StatusPill status={a.status} />
              </Link></li>
            ))}
          </ul>
        )}
      </Card>
    </>
  )
}
