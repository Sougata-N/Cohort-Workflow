import { useMemo, useState } from 'react'
import { Mail, Smartphone } from 'lucide-react'
import { useData } from '../data/context'
import { useTable } from '../data/loader'
import type { Requirement, OpenPo } from '../data/types'
import { buildAlerts, type Alert } from '../data/alerts'
import { ROLES } from '../data/workflow'
import { sevTone } from './Alerts'
import { Page, Card, Badge, Simulated, Skeleton, EmptyState } from '../components/ui'
import { FilterBar } from '../components/FilterBar'
import { useToast } from '../components/Toast'

/** Notification centre. Previews only: nothing is sent by push or mail. */
export default function Notifications() {
  const { scoped, asOf } = useData()
  const rq = useTable<Requirement>('requirement_forecast.json')
  const po = useTable<OpenPo>('open_pos.json')
  const [role, setRole] = useState<string>(ROLES[0])
  const [sel, setSel] = useState<string | null>(null)
  const [read, setRead] = useState<Set<string>>(new Set())
  const { toast, node } = useToast()
  const all = useMemo(() => buildAlerts(scoped, rq.data ?? [], po.data ?? []), [scoped, rq.data, po.data])
  const mine = all.filter((a) => a.recipients.includes(role))
  const cur: Alert | undefined = mine.find((a) => a.id === sel) ?? mine[0]
  return (
    <Page title="Notifications" subtitle="Notification centre with push and email previews, by recipient role." actions={<Simulated />}>
      <FilterBar ignored={['prt', 'fy']} />
      {rq.status === 'loading' ? <Skeleton rows={6} /> : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Card title="Centre" tags={<Simulated />} actions={<select className="field !w-52" aria-label="Recipient role" value={role} onChange={(e) => { setRole(e.target.value); setSel(null) }}>{ROLES.map((r) => <option key={r}>{r}</option>)}</select>}>
            {mine.length === 0 ? <EmptyState title="No notifications for this role" hint="Change the role or clear the filters." /> : (
              <ul className="grid gap-2 max-h-[560px] overflow-auto" aria-label="Notifications">
                {mine.slice(0, 80).map((a) => (
                  <li key={a.id}><button onClick={() => { setSel(a.id); setRead(new Set(read).add(a.id)) }} className={`w-full text-left card !p-3 grid gap-1 cursor-pointer ${cur?.id === a.id ? '' : ''}`} style={cur?.id === a.id ? { boxShadow: 'var(--focus-ring)' } : undefined}>
                    <span className="flex gap-2 items-center flex-wrap"><Badge tone={sevTone(a.severity)}>{a.severity}</Badge><Badge tone={a.source === 'Rule' ? 'info' : 'accent'}>{a.source}</Badge>{!read.has(a.id) && <Badge tone="accent">New</Badge>}</span>
                    <strong>{a.title}</strong><span className="caption">Owner {a.owner}. Action: {a.action}.</span></button></li>))}
              </ul>)}
            <p className="caption mt-3">{mine.length} notification(s) for {role}. Recipients are chosen by role from the alert type.</p>
          </Card>
          <div className="grid gap-4 content-start">
            {cur && (<>
              <Card title={<><Smartphone size={16} aria-hidden />Push preview</>} tags={<Simulated />}>
                <div className="rounded-md border border-line-strong bg-surface2 p-3 grid gap-1 max-w-sm" data-testid="push-preview">
                  <span className="caption">HZL inventory - now</span><strong>{cur.title}</strong><span className="text-sm">{cur.action}</span></div>
              </Card>
              <Card title={<><Mail size={16} aria-hidden />Email preview</>} tags={<Simulated />}>
                <div className="rounded-md border border-line-strong p-3 grid gap-2 text-sm" data-testid="email-preview">
                  <div className="caption">To: {cur.recipients.join(', ')} (role mailboxes)<br />Subject: [{cur.severity.toUpperCase()}] {cur.title}</div>
                  <p>{cur.detail}</p><p><strong>Owner:</strong> {cur.owner}<br /><strong>Action:</strong> {cur.action}<br /><strong>Basis:</strong> {cur.source === 'Rule' ? 'Rule result' : 'Prediction'} on data as of {asOf}.</p>
                  <p className="caption">Simulated - not connected. This message was not sent.</p></div>
                <div className="flex gap-2 mt-3"><button className="btn btn-primary" onClick={() => toast('Preview only: nothing was sent (simulated)')}>Send test (simulated)</button></div>
              </Card></>)}
            <Card title="Recipients by role"><table className="tbl"><thead><tr><th>Role</th><th className="num">Alerts</th></tr></thead><tbody>
              {ROLES.map((r) => <tr key={r}><td>{r}</td><td className="num">{all.filter((a) => a.recipients.includes(r)).length}</td></tr>)}</tbody></table></Card>
          </div>
        </div>)}
      {node}
    </Page>
  )
}
