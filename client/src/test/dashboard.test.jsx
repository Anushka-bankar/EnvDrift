import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import api from '../services/api'
import Dashboard from '../pages/Dashboard'
import { renderWithProviders } from './utils'

// Recharts needs real layout; swap it for inert stubs so we test OUR rendering/data flow.
vi.mock('recharts', () => {
  const Stub = ({ children }) => <div>{children}</div>
  return { ResponsiveContainer: Stub, PieChart: Stub, Pie: Stub, Cell: Stub, BarChart: Stub, Bar: Stub, LineChart: Stub, Line: Stub, XAxis: Stub, YAxis: Stub, CartesianGrid: Stub, Tooltip: Stub }
})

const stats = {
  totals: { projects: 2, environments: 6, comparisons: 5 },
  issues: { critical: 3, warnings: 9, high: 4, medium: 3, low: 2, info: 1 },
  severityDistribution: [], readiness: { ready: 1, review: 1, attention: 1 }, scoreTrend: [],
  recentActivity: [{ id: 'c1', report: 'r1', projectName: 'Shop API', source: { name: 'Development' }, target: { name: 'Production' }, createdAt: new Date().toISOString(), score: 72, status: 'review' }],
}

describe('Dashboard', () => {
  afterEach(() => vi.restoreAllMocks())

  it('shows a loading state, then real data from the API', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({ data: { data: stats } })
    renderWithProviders(<Dashboard />)
    expect(screen.getByText('Dashboard')).toBeInTheDocument()
    expect(await screen.findByText('Critical issues')).toBeInTheDocument()
    expect(api.get).toHaveBeenCalledWith('/dashboard/stats')
    expect(screen.getByText('Shop API')).toBeInTheDocument()
    expect(screen.getByText('9')).toBeInTheDocument() // warnings straight from the API payload
    expect(screen.getByText('Needs review')).toBeInTheDocument()
  })

  it('shows an empty state for new accounts', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({ data: { data: { ...stats, totals: { projects: 0, environments: 0, comparisons: 0 } } } })
    renderWithProviders(<Dashboard />)
    expect(await screen.findByText('Create your first project')).toBeInTheDocument()
  })

  it('shows the error and lets the user retry', async () => {
    const spy = vi.spyOn(api, 'get').mockRejectedValueOnce({ response: { data: { message: 'Database unavailable' } } }).mockResolvedValueOnce({ data: { data: stats } })
    renderWithProviders(<Dashboard />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Database unavailable')
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Critical issues')).toBeInTheDocument()
    expect(spy).toHaveBeenCalledTimes(2)
  })
})
