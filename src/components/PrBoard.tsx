import { useState } from 'react'
import { Download, MessageSquare, RotateCcw } from 'lucide-react'
import { STAGES, ROLES, transition, addComment, exportApproved, type PrDraft, type Stage } from '../data/workflow'
import { inr, num } from '../data/format'
import { Badge, Simulated, EmptyState } from './ui'

const tone = (s: Stage) => (s === 'Approved' ? 'success' : s === 'Rejected' ? 'danger' : s === 'Under review' ? 'warning' : 'info')

/** Four-column requisition board. Moves, comments and history are stored in the browser only. */
export function PrBoard({ store, upsert, reset, toast }: { store: Record<string, PrDraft>; upsert: (d: PrDraft) => void; reset: () => void; toast: (m: string) => void }) {
  const [open, setOpen] = useState<string | null>(null)
  const [role, setRole] = useState<string>(ROLES[0])
  const [text, setText] = useState('')
  const all = Object.values(store)
  const sel = open ? store[open] : null
  const move = (d: PrDraft, to: Stage) => { upsert(transition(d, to, role, text.trim() || `Moved to ${to}`)); setText(''); toast(`${d.material_id} moved to ${to} (simulated)`) }
  return (
    <div className="grid gap-4">
      <div className="flex items-center gap-2 flex-wrap justify-between">
        <div className="flex gap-2 items-center flex-wrap"><Simulated /><span className="caption">Stored in this browser only; nothing is sent. Acting as</span>
          <select className="field !w-48" aria-label="Acting role" value={role} onChange={(e) => setRole(e.target.value)}>{ROLES.map((r) => <option key={r}>{r}</option>)}</select></div>
        <div className="flex gap-2">
          <button className="btn" onClick={() => { const n = exportApproved(store); toast(n ? `Exported ${n} approved requisition(s)` : 'No approved requisitions to export') }}><Download size={14} aria-hidden />Export approved (CSV)</button>
          <button className="btn btn-ghost" onClick={() => { reset(); setOpen(null); toast('Workflow cleared') }}><RotateCcw size={14} aria-hidden />Clear</button></div>
      </div>
      {all.length === 0 ? <EmptyState title="No requisitions in the workflow yet" hint="Use Add to workflow on the suggestions below." /> : (
        <div className="grid gap-3 md:grid-cols-4">
          {STAGES.map((s) => { const items = all.filter((d) => d.stage === s); return (
            <div key={s} className="bg-surface2 rounded-md p-3 grid gap-2 content-start min-h-24" aria-label={s}>
              <div className="flex justify-between items-center"><strong>{s}</strong><Badge tone={tone(s)}>{items.length}</Badge></div>
              {items.map((d) => (
                <button key={d.id} onClick={() => setOpen(d.id)} className={`text-left card !p-3 grid gap-1 cursor-pointer ${open === d.id ? 'ring-2' : ''}`} style={open === d.id ? { boxShadow: 'var(--focus-ring)' } : undefined}>
                  <strong>{d.material_id}</strong><span className="caption">{num(d.qty)} {d.uom} - {inr(d.value_inr)}</span><span className="caption">PR date {d.pr_date}</span></button>))}
            </div>) })}
        </div>)}
      {sel && (
        <div className="card grid gap-3" aria-label={`Requisition ${sel.material_id}`}>
          <div className="flex justify-between flex-wrap gap-2"><h3>{sel.material_id} <Badge tone={tone(sel.stage)}>{sel.stage}</Badge></h3><button className="btn btn-sm btn-ghost" onClick={() => setOpen(null)}>Close</button></div>
          <div className="caption">{num(sel.qty)} {sel.uom}, {inr(sel.value_inr)}, PR type {sel.pr_type}, PR date {sel.pr_date}</div>
          <label><span className="label">Comment (saved with the move)</span><input className="field" value={text} onChange={(e) => setText(e.target.value)} placeholder="Reason for the decision" /></label>
          <div className="flex gap-2 flex-wrap">
            {STAGES.filter((s) => s !== sel.stage).map((s) => <button key={s} className={`btn ${s === 'Approved' ? 'btn-primary' : ''}`} onClick={() => move(sel, s)}>Move to {s}</button>)}
            <button className="btn btn-ghost" disabled={!text.trim()} onClick={() => { upsert(addComment(sel, role, text.trim())); setText(''); toast('Comment added (simulated)') }}><MessageSquare size={14} aria-hidden />Add comment only</button></div>
          <div className="grid md:grid-cols-2 gap-4">
            <div><h3 className="mb-2">History</h3><ol className="grid gap-1 caption">{[...sel.history].reverse().map((h, i) => <li key={i}>{h.at.slice(0, 16).replace('T', ' ')} - {h.from ? `${h.from} to ` : ''}<strong className="text-ink">{h.to}</strong> by {h.by}: {h.comment}</li>)}</ol></div>
            <div><h3 className="mb-2">Comments</h3>{sel.comments.length === 0 ? <span className="caption">No comments yet.</span> : <ul className="grid gap-1 caption">{sel.comments.map((c, i) => <li key={i}>{c.at.slice(0, 16).replace('T', ' ')} - {c.by}: {c.text}</li>)}</ul>}</div>
          </div>
        </div>)}
    </div>
  )
}
