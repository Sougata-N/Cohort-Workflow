import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router-dom'
import { DataProvider } from './data/context'
import { Shell } from './components/Shell'
import { Skeleton } from './components/ui'

const S = {
  Overview: lazy(() => import('./screens/Overview')),
  Visibility: lazy(() => import('./screens/Visibility')),
  Idle: lazy(() => import('./screens/Idle')),
  Mtd: lazy(() => import('./screens/MtdYtd')),
  Forecast: lazy(() => import('./screens/Forecast')),
  Backtest: lazy(() => import('./screens/Backtest')),
  Requirements: lazy(() => import('./screens/Requirements')),
  Reorder: lazy(() => import('./screens/Reorder')),
  Rop: lazy(() => import('./screens/Rop')),
  Alerts: lazy(() => import('./screens/Alerts')),
  Notifications: lazy(() => import('./screens/Notifications')),
  Budget: lazy(() => import('./screens/Budget')),
  Kpis: lazy(() => import('./screens/Kpis')),
  Milestones: lazy(() => import('./screens/Milestones')),
  Reports: lazy(() => import('./screens/Reports')),
  Quality: lazy(() => import('./screens/Quality')),
  Materials: lazy(() => import('./screens/Materials')),
  Criticality: lazy(() => import('./screens/Criticality')),
  Mrp: lazy(() => import('./screens/Mrp')),
  Savings: lazy(() => import('./screens/Savings')),
  Now: lazy(() => import('./screens/NowVsBaseline')),
}

export function App() {
  return (
    <DataProvider>
      <Suspense fallback={<div className="p-6"><Skeleton rows={6} /></div>}>
        <Routes>
          <Route element={<Shell />}>
            <Route index element={<S.Overview />} />
            <Route path="visibility" element={<S.Visibility />} />
            <Route path="idle" element={<S.Idle />} />
            <Route path="mtd-ytd" element={<S.Mtd />} />
            <Route path="forecast" element={<S.Forecast />} />
            <Route path="backtest" element={<S.Backtest />} />
            <Route path="requirements" element={<S.Requirements />} />
            <Route path="reorder" element={<S.Reorder />} />
            <Route path="rop" element={<S.Rop />} />
            <Route path="alerts" element={<S.Alerts />} />
            <Route path="notifications" element={<S.Notifications />} />
            <Route path="budget" element={<S.Budget />} />
            <Route path="kpis" element={<S.Kpis />} />
            <Route path="milestones" element={<S.Milestones />} />
            <Route path="reports" element={<S.Reports />} />
            <Route path="data" element={<S.Quality />} />
            <Route path="materials" element={<S.Materials />} />
            <Route path="criticality" element={<S.Criticality />} />
            <Route path="mrp" element={<S.Mrp />} />
            <Route path="savings" element={<S.Savings />} />
            <Route path="now-vs-baseline" element={<S.Now />} />
            <Route path="*" element={<S.Overview />} />
          </Route>
        </Routes>
      </Suspense>
    </DataProvider>
  )
}
