import type { ReactNode } from 'react'
import { AlertTriangle, Inbox } from 'lucide-react'
import { fullInr } from '../data/format'

export const SIM = 'Simulated - not connected'

export function Badge({ tone = '', children, title }: { tone?: 'danger' | 'warning' | 'success' | 'info' | 'accent' | 'sim' | ''; children: ReactNode; title?: string }) {
  return <span className={`badge ${tone ? 'b-' + tone : ''}`} title={title}>{children}</span>
}
export const Simulated = ({ text = SIM }: { text?: string }) => <Badge tone="sim">{text}</Badge>
export const Tag = ({ kind }: { kind: 'Rule' | 'Prediction' | 'Backtest' | 'Assumed*' | 'Projection' }) => (
  <Badge tone={kind === 'Rule' ? 'info' : kind === 'Backtest' ? 'warning' : kind === 'Assumed*' ? '' : 'accent'}>{kind}</Badge>
)

export function Card({ title, tags, actions, children, className = '' }: { title?: ReactNode; tags?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card ${className}`}>
      {(title || actions) && (
        <div className="flex items-start justify-between gap-3 flex-wrap mb-3">
          <h3 className="card-title !mb-0">{title}{tags}</h3>
          {actions && <div className="flex gap-2 flex-wrap no-print">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  )
}

/** KPI tile. `note` says which filters it ignores; the full INR value is in the tooltip. */
export function Tile({ label, value, full, sub, tone, note }: { label: string; value: string; full?: number | string; sub?: ReactNode; tone?: 'danger' | 'warning' | 'success'; note?: string }) {
  const color = tone === 'danger' ? 'text-danger' : tone === 'warning' ? 'text-warning' : tone === 'success' ? 'text-success' : 'text-ink'
  return (
    <div className="card !p-4 flex flex-col gap-1 min-w-0" data-testid="tile">
      <span className="caption font-medium">{label}</span>
      <span className={`text-xl font-semibold ${color} truncate`} title={typeof full === 'number' ? fullInr(full) : full}>{value}</span>
      {sub && <span className="caption">{sub}</span>}
      {note && <span className="caption text-info">{note}</span>}
    </div>
  )
}

export const Grid = ({ cols = 4, children }: { cols?: 2 | 3 | 4 | 5; children: ReactNode }) => (
  <div className={`grid gap-4 grid-cols-1 sm:grid-cols-2 ${cols === 3 ? 'lg:grid-cols-3' : cols === 4 ? 'lg:grid-cols-4' : cols === 5 ? 'lg:grid-cols-5' : ''}`}>{children}</div>
)

export function Skeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="grid gap-3" aria-busy="true" aria-label="Loading">
      <div className="skeleton h-6 w-1/3" />
      {Array.from({ length: rows }, (_, i) => <div key={i} className="skeleton h-ctl-md" />)}
    </div>
  )
}
export function EmptyState({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center text-center gap-2 py-8 text-muted" role="status">
      <Inbox size={24} aria-hidden /><strong className="text-ink">{title}</strong>{hint && <span className="caption">{hint}</span>}{action}
    </div>
  )
}
export function ErrorState({ error, retry }: { error: string; retry?: () => void }) {
  return (
    <div className="card flex items-start gap-3 text-danger" role="alert">
      <AlertTriangle size={20} aria-hidden />
      <div className="grid gap-2"><strong>Could not load data</strong><span className="caption">{error}. Check that public/data/ is deployed next to the app.</span>
        {retry && <button className="btn btn-sm w-fit" onClick={retry}>Retry</button>}</div>
    </div>
  )
}
export function Page({ title, subtitle, children, actions }: { title: string; subtitle?: ReactNode; children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="grid gap-4">
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div className="grid gap-1 min-w-0"><h1>{title}</h1>{subtitle && <p className="caption max-w-3xl">{subtitle}</p>}</div>
        {actions && <div className="flex gap-2 flex-wrap no-print">{actions}</div>}
      </div>
      {children}
    </div>
  )
}
export const Note = ({ children }: { children: ReactNode }) => <p className="caption leading-body">{children}</p>
