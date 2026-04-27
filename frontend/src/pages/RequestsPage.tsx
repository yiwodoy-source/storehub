import React, { useEffect, useState, useCallback } from 'react'
import { requestsApi, itemsApi, usersApi, type Request, type Item, type User } from '../api/client'
import { useAuth } from '../hooks/useAuth'
import { useToast } from '../hooks/useToast'
import { Button, Modal, Confirm, EmptyState, Spinner, Field, statusBadge, ToastContainer } from '../components/ui'

// ── Request Detail Modal ──────────────────────────────
function RequestDetail({ req, onAction, onClose }: { req: Request; onAction: () => void; onClose: () => void }) {
  const { isAdmin } = useAuth()
  const { addToast } = useToast()
  const [loading, setLoading] = useState<string | null>(null)

  const act = async (action: () => Promise<any>, label: string) => {
    setLoading(label)
    try { await action(); onAction(); onClose() }
    catch (e: any) { addToast(e?.response?.data?.message ?? 'Action failed', 'error') }
    finally { setLoading(null) }
  }

  const steps = [
    { label: 'Submitted', done: true, date: req.createdAt },
    { label: 'Approved',  done: ['Approved','Issued'].includes(req.status), date: null },
    { label: 'Issued',    done: req.status === 'Issued', date: req.issuedAt, by: req.issuedBy?.name },
  ]
  if (req.status === 'Rejected')  steps.push({ label: 'Rejected',  done: false, date: null })
  if (req.status === 'Cancelled') steps.push({ label: 'Cancelled', done: false, date: null })

  return (
    <Modal open onClose={onClose}>
      <div className="flex items-center justify-between mb-5">
        <h3 className="text-base font-bold text-txt" id="modalTitle">{req.id.slice(0, 8)}…</h3>
        {statusBadge(req.status)}
      </div>

      <div className="grid grid-cols-2 gap-3 mb-5">
        {[
          ['Employee',   req.user.name],
          ['Department', req.user.department],
          ['Item',       req.item.name],
          ['Quantity',   req.qty],
          ...(isAdmin ? [['Stock', `${req.item.stock} (v${req.item.version})`]] : []),
        ].map(([k, v]) => (
          <div key={k} className="bg-bg-elevated rounded-lg p-3">
            <div className="text-[10px] text-txt-faint uppercase mb-1">{k}</div>
            <div className="text-sm font-semibold">{v}</div>
          </div>
        ))}
      </div>

      {/* Timeline */}
      <div className="text-xs font-semibold text-txt-muted mb-3 uppercase">Timeline</div>
      <div className="timeline mb-5">
        {steps.map((s, i) => (
          <div key={i} className="timeline-step">
            <div className={`timeline-dot ${s.done ? 'done' : s.label === 'Rejected' ? 'rejected' : s.label === 'Cancelled' ? 'cancelled' : 'waiting'}`} />
            <div>
              <div className="text-xs font-semibold text-txt">{s.label}</div>
              {s.date && <div className="text-[11px] text-txt-faint">{new Date(s.date).toLocaleString('en-IN')}{(s as any).by ? ` by ${(s as any).by}` : ''}</div>}
            </div>
          </div>
        ))}
      </div>

      {/* Actions */}
      {isAdmin && req.status === 'Pending' && (
        <div className="flex gap-2 pt-4 border-t border-bdr">
          <Button variant="success" size="sm" loading={loading === 'approve'} onClick={() => act(() => requestsApi.approve(req.id), 'approve')}>
            <i className="fas fa-check text-xs" /> Approve
          </Button>
          <Button variant="danger" size="sm" loading={loading === 'reject'} onClick={() => act(() => requestsApi.reject(req.id), 'reject')}>
            <i className="fas fa-xmark text-xs" /> Reject
          </Button>
        </div>
      )}
      {isAdmin && req.status === 'Approved' && (
        <div className="flex gap-2 pt-4 border-t border-bdr">
          <Button variant="primary" size="sm" loading={loading === 'issue'} disabled={req.item.stock < req.qty}
            onClick={() => act(() => requestsApi.issue(req.id, req.item.version), 'issue')}>
            <i className="fas fa-hand-holding text-xs" /> Issue
          </Button>
          <Button variant="danger" size="sm" loading={loading === 'reject'} onClick={() => act(() => requestsApi.reject(req.id), 'reject')}>
            <i className="fas fa-xmark text-xs" /> Reject
          </Button>
        </div>
      )}
      {!isAdmin && req.status === 'Pending' && (
        <div className="flex gap-2 pt-4 border-t border-bdr">
          <Button variant="warn" size="sm" loading={loading === 'cancel'} onClick={() => act(() => requestsApi.cancel(req.id), 'cancel')}>
            <i className="fas fa-ban text-xs" /> Cancel Request
          </Button>
        </div>
      )}
    </Modal>
  )
}

// ── New Request Modal ─────────────────────────────────
function NewRequestModal({ onSave, onClose }: { onSave: () => void; onClose: () => void }) {
  const { user, isAdmin } = useAuth()
  const { addToast } = useToast()
  const [items,   setItems]   = useState<Item[]>([])
  const [users,   setUsers]   = useState<User[]>([])
  const [itemId,  setItemId]  = useState('')
  const [userId,  setUserId]  = useState('')
  const [qty,     setQty]     = useState(1)
  const [maxQty,  setMaxQty]  = useState(999)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    itemsApi.list({ limit: '100' }).then(r => setItems(r.items)).catch(() => {})
    if (isAdmin) usersApi.list({ limit: '100' }).then(r => setUsers(r.items)).catch(() => {})
  }, [isAdmin])

  const selectedItem = items.find(i => i.id === itemId)
  const available    = selectedItem ? selectedItem.stock - selectedItem.reservedQty : 0

  const handleSubmit = async () => {
    if (!itemId || qty < 1) { addToast('Fill all fields', 'error'); return }
    if (isAdmin && !userId)  { addToast('Select an employee', 'error'); return }
    setLoading(true)
    try {
      await requestsApi.create({ itemId, qty, ...(isAdmin ? { userId } : {}) })
      addToast('Request submitted')
      onSave(); onClose()
    } catch (e: any) {
      addToast(e?.response?.data?.message ?? 'Failed to submit', 'error')
    } finally { setLoading(false) }
  }

  return (
    <Modal open onClose={onClose} title="New Request">
      <div className="flex flex-col gap-4">
        {isAdmin ? (
          <Field label="Employee" htmlFor="nr-user">
            <select id="nr-user" className="form-input" value={userId} onChange={e => setUserId(e.target.value)}>
              <option value="">Select employee</option>
              {users.map(u => <option key={u.id} value={u.id}>{u.name} — {u.department} ({u.empId})</option>)}
            </select>
          </Field>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-bg-elevated rounded-lg p-3">
              <div className="text-[10px] text-txt-faint uppercase mb-1">Employee</div>
              <div className="text-sm font-semibold">{user?.name}</div>
            </div>
            <div className="bg-bg-elevated rounded-lg p-3">
              <div className="text-[10px] text-txt-faint uppercase mb-1">Department</div>
              <div className="text-sm font-semibold">{user?.department}</div>
            </div>
          </div>
        )}

        <Field label="Item" htmlFor="nr-item">
          <select id="nr-item" className="form-input" value={itemId}
            onChange={e => { setItemId(e.target.value); setQty(1); const it = items.find(i => i.id === e.target.value); setMaxQty(it ? it.stock - it.reservedQty : 999) }}>
            <option value="">Select item</option>
            {items.filter(i => i.stock - i.reservedQty > 0).map(i => (
              <option key={i.id} value={i.id}>{i.name} ({i.stock - i.reservedQty} available)</option>
            ))}
          </select>
        </Field>

        <Field label={`Quantity${selectedItem ? ` (max ${available} ${selectedItem.unit})` : ''}`} htmlFor="nr-qty">
          <input id="nr-qty" type="number" min={1} max={maxQty} className="form-input" value={qty}
            onChange={e => setQty(Math.min(Number(e.target.value), maxQty))} />
        </Field>

        <div className="flex justify-end gap-2 mt-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={loading} onClick={handleSubmit}>Submit Request</Button>
        </div>
      </div>
    </Modal>
  )
}

// ── Main Page ─────────────────────────────────────────
export function RequestsPage() {
  const { isAdmin } = useAuth()
  const { toasts, addToast, removeToast } = useToast()
  const [reqs,      setReqs]      = useState<Request[]>([])
  const [loading,   setLoading]   = useState(true)
  const [page,      setPage]      = useState(1)
  const [total,     setTotal]     = useState(0)
  const [pages,     setPages]     = useState(1)
  const [status,    setStatus]    = useState('all')
  const [selected,  setSelected]  = useState<Request | null>(null)
  const [newOpen,   setNewOpen]   = useState(false)

  const load = useCallback(async (p = 1) => {
    setLoading(true)
    try {
      const data = await requestsApi.list({ page: String(p), limit: '20', ...(status !== 'all' ? { status } : {}) })
      setReqs(data.items); setTotal(data.total); setPages(data.pages); setPage(data.page)
    } finally { setLoading(false) }
  }, [status])

  useEffect(() => { load(1) }, [load])

  return (
    <div>
      <ToastContainer toasts={toasts} onRemove={removeToast} />
      <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <select className="form-input w-[150px]" value={status} onChange={e => { setStatus(e.target.value); setPage(1) }}>
            <option value="all">All Statuses</option>
            {['Pending','Approved','Issued','Rejected','Cancelled'].map(s => <option key={s}>{s}</option>)}
          </select>
          <span className="text-xs text-txt-faint">{total} request{total !== 1 ? 's' : ''}</span>
        </div>
        <Button variant="primary" onClick={() => setNewOpen(true)}>
          <i className="fas fa-plus text-xs" /> New Request
        </Button>
      </div>

      <div className="data-card overflow-hidden">
        <div className="overflow-x-auto">
          {loading ? (
            <div className="flex justify-center py-16"><Spinner className="text-2xl text-accent" /></div>
          ) : reqs.length === 0 ? (
            <EmptyState icon="fa-clipboard" message="No requests found"
              action={<Button variant="primary" onClick={() => setNewOpen(true)}><i className="fas fa-plus text-xs" /> Submit Request</Button>} />
          ) : (
            <table className="data-table">
              <thead><tr>
                <th scope="col">ID</th>
                {isAdmin && <><th scope="col">Employee</th><th scope="col">Dept</th></>}
                <th scope="col">Item</th>
                <th scope="col">Qty</th>
                <th scope="col">Status</th>
                <th scope="col">Requested</th>
                <th scope="col">Issued</th>
              </tr></thead>
              <tbody>
                {reqs.map(r => (
                  <tr key={r.id} className="clickable" onClick={() => setSelected(r)}>
                    <td className="font-mono text-xs text-txt-faint">{r.id.slice(0, 8)}…</td>
                    {isAdmin && <><td className="font-medium text-txt">{r.user.name}</td><td className="text-txt-muted">{r.user.department}</td></>}
                    <td className="text-txt">{r.item.name}</td>
                    <td className="font-semibold">{r.qty}</td>
                    <td>{statusBadge(r.status)}</td>
                    <td className="text-txt-faint text-xs">{new Date(r.createdAt).toLocaleDateString('en-IN')}</td>
                    <td className="text-txt-faint text-xs">{r.issuedAt ? new Date(r.issuedAt).toLocaleDateString('en-IN') : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        {pages > 1 && (
          <div className="pagination">
            <span className="pg-info">Page {page} of {pages}</span>
            <div className="pg-btns">
              <button className="pg-btn" disabled={page <= 1} onClick={() => load(page - 1)}><i className="fas fa-chevron-left text-[10px]" /></button>
              {Array.from({ length: Math.min(pages, 5) }, (_, i) => i + 1).map(p => (
                <button key={p} className={`pg-btn ${p === page ? 'active' : ''}`} onClick={() => load(p)}>{p}</button>
              ))}
              <button className="pg-btn" disabled={page >= pages} onClick={() => load(page + 1)}><i className="fas fa-chevron-right text-[10px]" /></button>
            </div>
          </div>
        )}
      </div>

      {selected  && <RequestDetail req={selected} onAction={() => load(page)} onClose={() => setSelected(null)} />}
      {newOpen   && <NewRequestModal onSave={() => load(1)} onClose={() => setNewOpen(false)} />}
    </div>
  )
}
