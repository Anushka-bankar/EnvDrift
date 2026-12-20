import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ReportView from '../components/ReportView'
import { errorMessage, fieldErrors } from '../services/api'
import { renderWithProviders } from './utils'

const report = {
  id: 'r1', project: 'p1', projectName: 'Shop API', createdAt: new Date().toISOString(),
  source: { name: 'Development', fileName: '.env.dev', configVersion: 1, environment: 'e1' },
  target: { name: 'Production', fileName: '.env.prod', configVersion: 2, environment: 'e2' },
  summary: { issueCount: 2, critical: 1, high: 0, medium: 0, low: 1, info: 1, warnings: 1, passedChecks: 1, totalChecks: 3 },
  score: { value: 72, max: 100, status: 'review', verdict: 'Some configuration issues should be reviewed before deploying.', rules: [{ severity: 'critical', penalty: 25 }, { severity: 'low', penalty: 3 }, { severity: 'info', penalty: 0 }], deductions: [{ findingId: 'F-001', severity: 'critical', penalty: 25, reason: 'CRITICAL: Required variable JWT_SECRET is missing' }, { findingId: 'F-002', severity: 'low', penalty: 3, reason: 'LOW: CORS_ORIGIN only exists in Production' }] },
  recommendations: ['Define JWT_SECRET in Production before deploying.'],
  findings: [
    { id: 'F-001', category: 'missing', severity: 'critical', key: 'JWT_SECRET', title: 'Required variable JWT_SECRET is missing', message: 'JWT_SECRET is required.', recommendation: 'Define JWT_SECRET.', locations: [] },
    { id: 'F-002', category: 'extra', severity: 'low', key: 'CORS_ORIGIN', title: 'CORS_ORIGIN only exists in Production', message: 'Maybe unused.', locations: [{ file: 'server.js', line: 12 }] },
    { id: 'F-003', category: 'modified', severity: 'info', key: 'API_URL', title: 'API_URL differs (expected)', message: 'Expected.', locations: [] },
  ],
  passedChecks: [{ id: 'x', label: 'No duplicate declarations in Production' }],
}

describe('ReportView', () => {
  it('shows score, verdict, counts and the explanation of every deduction', () => {
    renderWithProviders(<ReportView report={report} />)
    expect(screen.getByRole('img', { name: 'Readiness score 72 out of 100' })).toBeInTheDocument()
    expect(screen.getByText(/should be reviewed before deploying/)).toBeInTheDocument()
    expect(screen.getByText('Issues detected').previousSibling).toHaveTextContent('2')
    expect(screen.getByText('Required variable JWT_SECRET is missing', { selector: 'span' })).toBeInTheDocument()
    expect(screen.getByText('CRITICAL: Required variable JWT_SECRET is missing')).toBeInTheDocument()
    expect(screen.getByText('−25')).toBeInTheDocument()
    expect(screen.getByText('Define JWT_SECRET in Production before deploying.')).toBeInTheDocument()
  })

  it('filters findings by severity and shows source locations', async () => {
    renderWithProviders(<ReportView report={report} />)
    expect(screen.getByText('server.js:12')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /^critical 1$/ }))
    expect(screen.queryByText('CORS_ORIGIN only exists in Production')).not.toBeInTheDocument()
    expect(screen.getByText('Required variable JWT_SECRET is missing', { selector: 'span' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /^medium 0$/ }))
    expect(screen.getByText('No findings match this filter.')).toBeInTheDocument()
  })

  it('offers JSON and PDF export', () => {
    renderWithProviders(<ReportView report={report} />)
    expect(screen.getByRole('button', { name: /JSON/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /PDF/ })).toBeInTheDocument()
  })
})

describe('api helpers', () => {
  it('extracts messages and field errors', () => {
    expect(errorMessage({ response: { data: { message: 'Nope' } } })).toBe('Nope')
    expect(errorMessage({ request: {} })).toMatch(/Cannot reach the server/)
    expect(fieldErrors({ response: { data: { details: [{ path: 'email', message: 'bad' }] } } })).toEqual({ email: 'bad' })
  })
})
