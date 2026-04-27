import React, { useEffect, useState, useCallback } from 'react'
import { requestsApi, type Request } from '../api/client'
import { useToast } from '../hooks/useToast'
import { useAuth } from '../hooks/useAuth'
import { Button, EmptyState, Spinner, Modal, ToastContainer, statusBadge } from '../components/ui'

function ConfirmIssueModal({ req, onConfirm, onClose, loading }: { req: Request; onConfirm: () => void; onClose: () => void; loading: boolean }) {
  const after    = req.item.stock - req.qty
  const willWarn = after <= 0
  return (
    <Modal open onClose={onClose}>
      <div className="text-center">
        <div className="w-14 h-14 rounded-2xl bg-success-light flex items-center justify-center mx-auto mb-4">
          <i className="fas fa-hand-holding text-success text-xl" />
        </div>
        <h3 className="text-base font-bold text-txt mb-4" id="modalTitle">Confirm Issuance</h3>
        <div className="bg-bg-elevated rounded-lg p-4 mb-5 text-left">
          {[
            ['Item',        req.item.name],
            ['Employee',    req.user.name],
            ['Department',  req.user.department],
            ['Quantity',    req.qty],
            ['Stock after', after],
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between text-sm mb-2 last:mb-0">
              <span className="text-txt-muted">{k}</span>
              <span className={`font-semibold ${k === 'Stock after' && willWarn ? 'text-danger' : ''}`}>{v}</span>
            </div>
          ))}
          <div className="text-[10px] text-txt-faint mt-2">Version: v{req.item.version}</div>
        </div>
        <div className="flex justify-center gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="success" loading={loading} onClick={onConfirm}>Confirm Issue</Button>
        </div>
      </div>
    </Modal>
  )
}

export function IssuancePage() {
  const { toasts, addToast, removeToast } = useToast()
  const [reqs,      setReqs]      = useState<Request[]>([])
  const [loading,   setLoading]   = useState(true)
  const [issuing,   setIssuing]   = useState<Request | null>(null)
  const [actionLd,  setActionLd]  = useState<string | null>(null)
  const [page,      setPage]      = useState(1)
  const [pages,     setPages]     = useState(1)

  const load = useCallback(async (p = 1) => {
    setLoading(true)
    try {
      const pending  = await requestsApi.list({ status: 'Pending',  limit: '50' })
      const approved = await requestsApi.list({ status: 'Approved', limit: '50' })
      const all = [...pending.items, ...approved.items].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      )
      setReqs(all)
      setPages(Math.ceil(all.length / 20) || 1)
      setPage(p)
    } finally { setLoading(false) }
  }, [])

  useEffect(() => { load() }, [load])

  const handleApprove = async (id: string) => {
    setActionLd(id + '-approve')
    try { await requestsApi.approve(id); addToast('Approved'); load() }
    catch (e: any) { addToast(e?.response?.data?.message ?? 'Failed', 'error') }
    finally { setActionLd(null) }
  }

  const handleReject = async (id: string) => {
    setActionLd(id + '-reject')
    try { await requestsApi.reject(id); addToast('Rejected', 'info'); load() }
    catch (e: any) { addToast(e?.response?.data?.message ?? 'Failed', 'error') }
    finally { setActionLd(null) }
  }

  const handleIssue = async () => {
    if (!issuing) return
    setActionLd('issue')
    try {
      await requestsApi.issue(issuing.id, issuing.item.version)
      addToast('Issued successfully')
      setIssuing(null); load()
    } catch (e: any) {
      const msg = e?.response?.data?.message ?? 'Issue failed'
      const isConflict = e?.response?.data?.code === 'CONFLICT'
      addToast(msg, isConflict ? 'conflict' : 'error')
      setIssuing(null)
      if (isConflict) load() // refresh versions
    } finally { setActionLd(null) }
  }

  const paged = reqs.slice((page - 1) * 20, page * 20)

  return (
    <div>
      <ToastContainer toasts={toasts} onRemove={removeToast} />
      <div className="data-card overflow-hidden">
        <div className="px-5 py-4 border-b border-bdr flex items-center justify-between">
          <h3 className="text-sm font-semibold text-txt">Pending Approval / Issuance</h3>
          <span className="text-xs text-txt-faint">{reqs.length} request{reqs.length !== 1 ? 's' : ''}</span>
        </div>
        <div className="overflow-x-auto">
          {loading ? (
            <div className="flex justify-center py-16"><Spinner className="text-2xl text-accent" /></div>
          ) : paged.length === 0 ? (
            <EmptyState icon="fa-check-double" message="All caught up!" />
          ) : (
            <table className="data-table">
              <thead><tr>
                <th scope="col">Employee</th>
                <th scope="col">Dept</th>
                <th scope="col">Item</th>
                <th scope="col">Qty</th>
                <th scope="col">Available</th>
                <th scope="col">Status</th>
                <th scope="col">Date</th>
                <th scope="col">Actions</th>
              </tr></thead>
              <tbody>
                {paged.map(r => {
                  const avail    = r.item.stock
                  const canIssue = avail >= r.qty
                  return (
                    <tr key={r.id}>
                      <td className="font-medium text-txt">{r.user.name}</td>
                      <td className="text-txt-muted">{r.user.department}</td>
                      <td className="text-txt">{r.item.name}</td>
                      <td className="font-semibold">{r.qty}</td>
                      <td>
                        <span className={`font-semibold text-sm ${canIssue ? 'text-success' : 'text-danger'}`}>{avail}</span>
                        {!canIssue && <i className="fas fa-exclamation-triangle text-danger text-[10px] ml-1" />}
                      </td>
                      <td>{statusBadge(r.status)}</td>
                      <td className="text-txt-faint text-xs">{new Date(r.createdAt).toLocaleDateString('en-IN')}</td>
                      <td>
                        <div className="flex items-center gap-1">
                          {r.status === 'Pending' && <>
                            <Button size="sm" variant="success" loading={actionLd === r.id + '-approve'} onClick={() => handleApprove(r.id)}>
                              <i className="fas fa-check text-xs" /> Approve
                            </Button>
                            <Button size="icon" variant="ghost" loading={actionLd === r.id + '-reject'} onClick={() => handleReject(r.id)} aria-label="Reject">
                              <i className="fas fa-xmark text-xs" />
                            </Button>
                          </>}
                          {r.status === 'Approved' && <>
                            <Button size="sm" variant="primary" disabled={!canIssue} onClick={() => setIssuing(r)}>
                              <i className="fas fa-hand-holding text-xs" /> Issue
                            </Button>
                            <Button size="icon" variant="ghost" loading={actionLd === r.id + '-reject'} onClick={() => handleReject(r.id)} aria-label="Reject">
                              <i className="fas fa-xmark text-xs" />
                            </Button>
                          </>}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
        {pages > 1 && (
          <div className="pagination">
            <span className="pg-info">Page {page} of {pages}</span>
            <div className="pg-btns">
              <button className="pg-btn" disabled={page <= 1} onClick={() => setPage(p => p - 1)}><i className="fas fa-chevron-left text-[10px]" /></button>
              <button className="pg-btn" disabled={page >= pages} onClick={() => setPage(p => p + 1)}><i className="fas fa-chevron-right text-[10px]" /></button>
            </div>
          </div>
        )}
      </div>

      {issuing && (
        <ConfirmIssueModal req={issuing} onConfirm={handleIssue} onClose={() => setIssuing(null)} loading={actionLd === 'issue'} />
      )}
    </div>
  )
}
