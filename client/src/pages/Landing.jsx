import { Link } from 'react-router-dom'
import { GitCompareArrows, ScanSearch, Gauge, ShieldCheck } from 'lucide-react'
import Logo from '../components/Logo'
import { useAuth } from '../context/AuthContext'

// Illustrative sample only (clearly labelled) — not application data.
const sample = [
  { key: 'DATABASE_URL', dev: 'set', prod: 'set', state: 'expected difference', tone: 'text-slate-500' },
  { key: 'JWT_SECRET', dev: 'set', prod: 'missing', state: 'required variable missing', tone: 'text-red-700 font-medium' },
  { key: 'DEBUG', dev: 'true', prod: 'true', state: 'debug enabled in production', tone: 'text-orange-700 font-medium' },
  { key: 'CORS_ORIGIN', dev: '*', prod: '*', state: 'wildcard origin in production', tone: 'text-orange-700 font-medium' },
  { key: 'STRIPE_KEY', dev: 'set', prod: 'set', state: 'matches', tone: 'text-emerald-700' },
]

export default function Landing() {
  const { user } = useAuth()
  return (
    <div className="min-h-screen bg-white">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <div className="flex items-center gap-2"><Logo /><span className="text-lg font-semibold tracking-tight">EnvDrift</span></div>
        <nav className="flex items-center gap-2 text-sm">
          {user ? <Link to="/dashboard" className="rounded-lg bg-indigo-600 px-3.5 py-2 font-medium text-white hover:bg-indigo-700">Open dashboard</Link> : <>
            <Link to="/login" className="rounded-lg px-3.5 py-2 font-medium text-slate-600 hover:bg-slate-100">Log in</Link>
            <Link to="/register" className="rounded-lg bg-indigo-600 px-3.5 py-2 font-medium text-white hover:bg-indigo-700">Create account</Link>
          </>}
        </nav>
      </header>

      <section className="mx-auto grid max-w-6xl items-center gap-12 px-6 pb-20 pt-12 lg:grid-cols-2">
        <div>
          <h1 className="text-4xl font-semibold leading-tight tracking-tight text-slate-900 sm:text-5xl">Find configuration drift before it reaches production.</h1>
          <p className="mt-5 max-w-lg text-lg text-slate-600">Upload your .env or JSON files for development, staging and production. EnvDrift compares them, scans your source for the variables your code really uses, and tells you whether an environment is ready to deploy.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to={user ? '/dashboard' : '/register'} className="rounded-lg bg-indigo-600 px-5 py-3 text-sm font-medium text-white shadow-sm hover:bg-indigo-700">Start auditing</Link>
            <a href="#how" className="rounded-lg border border-slate-300 px-5 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50">How it works</a>
          </div>
          <p className="mt-4 flex items-center gap-2 text-sm text-slate-500"><ShieldCheck className="h-4 w-4 text-emerald-600" aria-hidden /> Secret values are read in memory and never stored.</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 shadow-sm" aria-label="Example comparison">
          <div className="mb-3 flex items-center justify-between px-1 text-xs text-slate-500">
            <span className="font-medium text-slate-700">Development → Production</span><span>Example output</span>
          </div>
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-3 py-2 font-medium">Variable</th><th className="px-3 py-2 font-medium">Dev</th><th className="px-3 py-2 font-medium">Prod</th><th className="px-3 py-2 font-medium">Finding</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {sample.map((r) => (
                  <tr key={r.key}><td className="px-3 py-2 font-mono text-xs">{r.key}</td><td className="px-3 py-2 text-slate-500">{r.dev}</td><td className="px-3 py-2 text-slate-500">{r.prod}</td><td className={`px-3 py-2 text-xs ${r.tone}`}>{r.state}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm">
            <span className="text-slate-600">Readiness score</span><span className="font-semibold text-red-600">40 / 100 · Needs attention</span>
          </div>
        </div>
      </section>

      <section id="how" className="border-t border-slate-200 bg-slate-50 py-16">
        <div className="mx-auto grid max-w-6xl gap-6 px-6 md:grid-cols-3">
          {[
            { icon: GitCompareArrows, title: 'Compare environments', body: 'See what is missing, extra or different between environments. Rules tell EnvDrift which differences are intentional, so a different DATABASE_URL is never flagged as an error.' },
            { icon: ScanSearch, title: 'Scan your source', body: 'Parse JavaScript and TypeScript to find every process.env and import.meta.env reference, with file and line, and match them against your configuration.' },
            { icon: Gauge, title: 'Understand the score', body: 'Every readiness score starts at 100 and loses a documented amount per finding. The report lists each deduction, so you can explain exactly why.' },
          ].map(({ icon: Icon, title, body }) => (
            <div key={title} className="rounded-xl border border-slate-200 bg-white p-6">
              <Icon className="h-5 w-5 text-indigo-600" aria-hidden />
              <h2 className="mt-3 font-semibold">{title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{body}</p>
            </div>
          ))}
        </div>
        <p className="mx-auto mt-8 max-w-6xl px-6 text-xs text-slate-500">EnvDrift is a configuration audit. A high score does not guarantee a deployment will succeed.</p>
      </section>
    </div>
  )
}
