import React, { useEffect, useState, useCallback } from 'react'
import { transactionsApi, type Transaction } from '../api/client'
import { useAuth } from '../hooks/useAuth'
import { useToast } from '../hooks/useToast'
import { Button, EmptyState, Spinner, ToastContainer } from '../components/ui'

export function TransactionsPage() {
  const { isAdmin } = useAuth()
  const { toasts, addToast, removeToast } = useToast()
  const [txns,    setTxns]    = useState<Transaction[]>([])
  const [summary, setSummary] = useState({ totalIn: 0, totalOut: 0, countIn: 0, countOut: 0 })
  const [loading, setLoading] = useState(true)
  const [page,    setPage]    = useState(1)
  const [total,   setTotal]   = useState(0)
  const [pages,   setPages]   = useState(1)
  const [type,    setType]    = useState('all')
  const [date,    setDate]    = useState('')

  const load = useCallback(async (p = 1) => {
    setLoading(true)
    try {
      const params: Record<string, string> = { page: String(p), limit: '20' }
      if (type !== 'all') params.type = type
      if (date)           params.date = date
      const data = await transactionsApi.list(params) as any
      setTxns(data.items)
      setTotal(data.total)
      setPages(data.pages)
      setPage(data.page)
      setSummary(data.summary)
    } finally { setLoading(false) }
  }, [type, date])

  useEffect(() => { load(1) }, [load])

  const handleExport = async () => {
    try {
      const res = await transactionsApi.export()
      const url = URL.createObjectURL(res.data as Blob)
      const a   = document.createElement('a')
      a.href     = url
      a.download = `transactions_${new Date().toISOString().split('T')[0]}.csv`
      a.click()
      URL.revokeObjectURL(url)
      addToast('CSV downloaded', 'info')
    } catch { addToast('Export failed', 'error') }
  }

  const net = summary.totalIn - summary.totalOut

  return (
    <div>
      <ToastContainer toasts={toasts} onRemove={removeToast} />

      <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <select className="form-input w-[130px]" value={type} onChange={e => { setType(e.target.value); setPage(1) }}>
            <option value="all">All Types</option>
            <option value="IN">Stock In</option>
            <option value="OUT">Stock Out</option>
          </select>
          <input type="date" className="form-input w-[160px]" value={date}
            onChange={e => { setDate(e.target.value); setPage(1) }} />
          {date && (
            <button className="text-xs text-accent hover:underline" onClick={() => setDate('')}>Clear date</button>
          )}
        </div>
        {isAdmin && (
          <Button variant="ghost" size="sm" onClick={handleExport}>
            <i className="fas fa-download text-xs" /> Export CSV
          </Button>
        )}
      </div>

      <div className="data-card overflow-hidden">
        {/* Summary bar */}
        <div className="flex items-center gap-6 px-5 py-3 border-b border-bdr bg-bg/50 flex-wrap">
          <div className="text-xs"><span className="text-txt-faint">IN: </span><span className="text-success font-bold">+{summary.totalIn}</span></div>
          <div className="text-xs"><span className="text-txt-faint">OUT: </span><span className="text-danger font-bold">-{summary.totalOut}</span></div>
          <div className="text-xs"><span className="text-txt-faint">Net: </span><span className={`font-bold ${net >= 0 ? 'text-success' : 'text-danger'}`}>{net >= 0 ? '+' : ''}{net}</span></div>
          <div className="text-xs text-txt-faint ml-auto">{total} record{total !== 1 ? 's' : ''}</div>
        </div>

        <div className="overflow-x-auto">
          {loading ? (
            <div className="flex justify-center py-16"><Spinner className="text-2xl text-accent" /></div>
          ) : txns.length === 0 ? (
            <EmptyState icon="fa-arrow-right-arrow-left" message="No transactions found" />
          ) : (
            <table className="data-table">
              <thead><tr>
                <th scope="col">Type</th>
                <th scope="col">Item</th>
                <th scope="col">Category</th>
                <th scope="col">Qty</th>
                <th scope="col">Reference</th>
                {isAdmin && <th scope="col">User</th>}
                <th scope="col">Date</th>
              </tr></thead>
              <tbody>
                {txns.map(t => (
                  <tr key={t.id}>
                    <td>
                      <span className={`badge badge-${t.type === 'IN' ? 'in' : 'out'}`}>
                        <i className={`fas fa-arrow-${t.type === 'IN' ? 'down' : 'up'} text-[9px]`} /> {t.type}
                      </span>
                    </td>
                    <td className="font-medium text-txt">{t.item.name}</td>
                    <td><span className="text-xs text-txt-muted bg-bg-elevated px-2 py-1 rounded-md">{t.item.category}</span></td>
                    <td className={`font-bold ${t.type === 'IN' ? 'text-success' : 'text-danger'}`}>
                      {t.type === 'IN' ? '+' : '-'}{t.qty}
                    </td>
                    <td className="text-txt-muted text-xs max-w-[200px] truncate">{t.reference ?? '—'}</td>
                    {isAdmin && <td className="text-txt-muted text-xs">{t.user?.name ?? 'System'}</td>}
                    <td className="text-txt-faint text-xs whitespace-nowrap">
                      {new Date(t.date).toLocaleDateString('en-IN')}, {new Date(t.date).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                    </td>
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
    </div>
  )
}
