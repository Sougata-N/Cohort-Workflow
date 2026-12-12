import { describe, it, expect, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { App } from '../App'

// jsdom has no canvas or ResizeObserver; charts are drawn by ECharts, which is covered by browser checks.
vi.mock('../components/Chart', () => ({ Chart: ({ label }: { label: string }) => <div role="img" aria-label={label} />, axisStyle: () => ({}), palette: () => [] }))
vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} unobserve() {} })

const SCREENS: [string, RegExp][] = [
  ['/', /Overview/], ['/visibility', /Visibility/], ['/idle', /Idle and obsolete/], ['/mtd-ytd', /MTD \/ YTD consumption/], ['/forecast', /Demand forecast 2026/],
  ['/backtest', /Backtest and correction/], ['/requirements', /Requirement forecast/], ['/reorder', /Reorder and requisition workflow/], ['/rop', /ROP history and suggested ROP/],
  ['/alerts', /^Alerts$/], ['/notifications', /^Notifications$/], ['/budget', /Budget and plan vs actual/], ['/kpis', /^KPIs$/], ['/milestones', /^Milestones$/],
  ['/reports', /^Reports$/], ['/data', /Data quality/], ['/materials', /All materials/],
  ['/criticality', /Criticality score/], ['/mrp', /MRP eligibility/], ['/savings', /Savings from advised quantities/], ['/now-vs-baseline', /Now vs baseline/],
]
describe('every screen renders from the published data', () => {
  for (const [path, title] of SCREENS) {
    it(`renders ${path}`, async () => {
      render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>)
      await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: title })).toBeInTheDocument(), { timeout: 8000 })
      expect(screen.getAllByTestId('asof-strip')[0]).toHaveTextContent(/Data as of 2025-12-31/)
      expect(screen.getAllByTestId('asof-strip')[0]).toHaveTextContent(/Variance = Plan - PO \(\+ means under plan\)/)
      expect(screen.getAllByTestId('asof-strip')[0]).toHaveTextContent(/Next refresh/)
      expect(screen.queryByRole('alert')).toBeNull()
    }, 15000)
  }
  it('filters from the URL change the scope', async () => {
    render(<MemoryRouter initialEntries={['/?type=ZSPR']}><App /></MemoryRouter>)
    await waitFor(() => expect(screen.getByTestId('scope-count')).toBeInTheDocument(), { timeout: 8000 })
    const all = Number(/(\d+)/.exec(screen.getByTestId('scope-count').textContent!)![1])
    expect(all).toBeGreaterThan(0); expect(all).toBeLessThan(92)
  })
})
