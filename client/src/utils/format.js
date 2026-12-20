export const SEVERITIES = ['critical', 'high', 'medium', 'low', 'info']

export const severityStyle = {
  critical: 'bg-red-50 text-red-700 ring-red-200',
  high: 'bg-orange-50 text-orange-700 ring-orange-200',
  medium: 'bg-amber-50 text-amber-800 ring-amber-200',
  low: 'bg-sky-50 text-sky-700 ring-sky-200',
  info: 'bg-slate-100 text-slate-600 ring-slate-200',
}
export const severityHex = { critical: '#dc2626', high: '#ea580c', medium: '#d97706', low: '#0284c7', info: '#94a3b8' }

export const statusMeta = {
  ready: { label: 'Ready', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200', color: '#059669' },
  review: { label: 'Needs review', cls: 'bg-amber-50 text-amber-800 ring-amber-200', color: '#d97706' },
  attention: { label: 'Needs attention', cls: 'bg-red-50 text-red-700 ring-red-200', color: '#dc2626' },
}

export const categoryLabel = {
  missing: 'Missing variables',
  modified: 'Modified values',
  risk: 'Risky configuration',
  extra: 'Extra variables',
  duplicate: 'Duplicate declarations',
  source: 'Source code scan',
}

export const fmtDate = (d) => (d ? new Date(d).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—')
export const fmtDay = (d) => (d ? new Date(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '—')
export const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s)

// "A, B\nC" -> ['A','B','C']
export const parseList = (text) => [...new Set(String(text || '').split(/[\s,]+/).map((s) => s.trim()).filter(Boolean))]
