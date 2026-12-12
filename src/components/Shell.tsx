import { useEffect, useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { Menu, Moon, Sun, X } from 'lucide-react'
import { useData } from '../data/context'
import { Simulated } from './ui'
import { NAV } from '../nav'

function useTheme() {
  const [t, setT] = useState<'light' | 'dark'>(() => (document.documentElement.dataset.theme as 'light' | 'dark') || 'light')
  useEffect(() => { document.documentElement.dataset.theme = t; try { localStorage.setItem('hzl-theme', t) } catch { /* private mode */ } }, [t])
  return [t, () => setT(t === 'light' ? 'dark' : 'light')] as const
}

/** Strip shown on every screen: as-of, last and next refresh, data label, and the plan-variance convention. */
export function AsOfStrip() {
  const { manifest, asOf } = useData()
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 caption" data-testid="asof-strip">
      <span><strong className="text-ink">Data as of {asOf}</strong></span>
      <span>Last refresh {manifest.refresh.last_refresh_ist}</span>
      <span title={manifest.refresh.scheduling}>Next refresh {manifest.refresh.next_refresh_ist}* (not scheduled)</span>
      <span>{manifest.data_label}</span>
      <span>Variance = Plan - PO (+ means under plan)</span>
    </div>
  )
}

export function Shell() {
  const [theme, toggle] = useTheme()
  const [open, setOpen] = useState(false)
  const { dims } = useData()
  const nav = (
    <nav aria-label="Screens" className="grid gap-1">
      {NAV.map((g) => (
        <div key={g.group} className="grid gap-1 mb-3">
          <span className="caption font-semibold uppercase tracking-wide px-3">{g.group}</span>
          {g.items.map((i) => (
            <NavLink key={i.path} to={{ pathname: i.path }} onClick={() => setOpen(false)} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              <i.icon size={16} aria-hidden />{i.title}
            </NavLink>
          ))}
        </div>
      ))}
    </nav>
  )
  return (
    <div className="min-h-screen lg:grid" style={{ gridTemplateColumns: 'var(--sidebar-w) 1fr' }}>
      <aside className="hidden lg:block bg-surface border-r border-line p-4 sticky top-0 h-screen overflow-auto">
        <div className="font-semibold text-base mb-1">HZL AI inventory control</div>
        <div className="caption mb-4">{dims.plant.plant_id}</div>
        {nav}
      </aside>
      {open && (
        <div className="lg:hidden fixed inset-0 z-30 bg-bg overflow-auto p-4" role="dialog" aria-modal="true" aria-label="Screens">
          <div className="flex justify-between items-center mb-4"><strong>HZL AI inventory control</strong>
            <button className="btn btn-ghost" onClick={() => setOpen(false)} aria-label="Close menu"><X size={18} /></button></div>
          {nav}
        </div>
      )}
      <div className="min-w-0">
        <header className="topbar bg-surface border-b border-line px-4 sm:px-6 py-3 grid gap-2 sticky top-0 z-20">
          <div className="flex items-center gap-3 justify-between">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <button className="btn btn-ghost lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><Menu size={18} /></button>
              <span className="font-semibold truncate lg:hidden">HZL AI inventory control</span>
            </div>
            <div className="flex items-center gap-2 shrink-0"><span className="sm:hidden"><Simulated text="Simulated" /></span><span className="hidden sm:inline-flex"><Simulated text="Simulated demo data" /></span>
              <button className="btn btn-ghost" onClick={toggle} aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}>{theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}</button></div>
          </div>
          <AsOfStrip />
        </header>
        <main className="max-w-content mx-auto px-4 sm:px-6 py-6"><Outlet /></main>
      </div>
    </div>
  )
}
