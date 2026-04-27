import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { reportingApi, requestsApi, transactionsApi, type DashboardStats, type Request, type Transaction } from '../api/client'
import { Spinner, statusBadge, EmptyState } from '../components/ui'

function StatCard({ icon, color, label, value, sub }: { icon: string; color: string; label: string; value: string | number; sub: string }) {
  return (
    <div className="stat-card" style={{ '--stripe-color': color } as any}>
      <div className="flex items-center justify-between mb-3">
        <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: color + '18' }}>
          <i className={`fas ${icon} text-sm`} style={{ color }} />
        </div>
        <span className="text-[10px] text-txt-faint font-medium uppercase tracking-wider">{label}</span>
      </div>
      <div className="text-2xl font-bold text-txt">{value}</div>
      <div className="text-xs text-txt-muted mt-1">{sub}</div>
    </div>
  )
}

export function DashboardPage() {
  const { user, isAdmin } = useAuth()
  const navigate = useNavigate()
  const [stats,   setStats]   = useState<DashboardStats | null>(null)
  const [reqs,    setReqs]    = useState<Request[]>([])
  const [txns,    setTxns]    = useState<Transaction[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const loadAll = async () => {
      try {
        const [reqsData, txnsData] = await Promise.all([
          requestsApi.list({ limit: '5' }),
          transactionsApi.list({ limit: '5' }),
        ])
        setReqs(reqsData.items)
        setTxns((txnsData as any).items)
        if (isAdmin) {
          const s = await reportingApi.dashboard()
          setStats(s)
        }
      } finally { setLoading(false) }
    }
    loadAll()
  }, [isAdmin])

  if (loading) return <div className="flex justify-center py-20"><Spinner className="text-2xl text-accent" /></div>

  const adminStats = stats ? [
    { icon: 'fa-boxes-stacked',        color: '#f59e0b', label: 'Total Items',  value: stats.totalItems,              sub: `${stats.activeItems} active` },
    { icon: 'fa-cubes',                color: '#10b981', label: 'Total Stock',  value: stats.totalStock.toLocaleString(), sub: 'Units' },
    { icon: 'fa-triangle-exclamation', color: '#f43f5e', label: 'Low Stock',    value: stats.lowStockItems,           sub: `${stats.outOfStockItems} out` },
    { icon: 'fa-clock',                color: '#38bdf8', label: 'Pending',      value: stats.pendingRequests,         sub: `${stats.approvedRequests} approved` },
  ] : []

  const empStats = [
    { icon: 'fa-paper-plane', color: '#f59e0b', label: 'My Requests',  value: reqs.length,                               sub: `${reqs.filter(r => r.status === 'Issued').length} issued` },
    { icon: 'fa-clock',       color: '#38bdf8', label: 'Pending',      value: reqs.filter(r => r.status === 'Pending').length, sub: 'Awaiting' },
    { icon: 'fa-check-circle',color: '#10b981', label: 'Issued',       value: reqs.filter(r => r.status === 'Issued').length,  sub: 'Done' },
    { icon: 'fa-arrow-right-arrow-left', color: '#8892a8', label: 'Transactions', value: txns.length, sub: '' },
  ]

  const displayStats = isAdmin ? adminStats : empStats

  return (
    <div>
      <div className="stat-grid grid grid-cols-4 gap-4 mb-6">
        {displayStats.map(s => <StatCard key={s.label} {...s} />)}
      </div>

      <div className="grid grid-cols-3 gap-4 mb-4">
        {/* Recent Requests */}
        <div className="col-span-2 data-card">
          <div className="px-5 py-4 border-b border-bdr flex items-center justify-between">
            <h3 className="text-sm font-semibold text-txt">{isAdmin ? 'Recent Requests' : 'My Requests'}</h3>
            <button className="text-xs text-accent hover:underline" onClick={() => navigate('/requests')}>View all</button>
          </div>
          <div className="overflow-x-auto">
            {reqs.length === 0 ? <EmptyState icon="fa-clipboard" message="No requests yet" /> : (
              <table className="data-table">
                <thead><tr>
                  <th scope="col">ID</th>
                  {isAdmin && <><th scope="col">Employee</th><th scope="col">Dept</th></>}
                  <th scope="col">Item</th>
                  <th scope="col">Qty</th>
                  <th scope="col">Status</th>
                  <th scope="col">Date</th>
                </tr></thead>
                <tbody>
                  {reqs.map(r => (
                    <tr key={r.id} className="clickable" onClick={() => navigate('/requests')}>
                      <td className="font-mono text-xs text-txt-faint">{r.id.slice(0, 8)}…</td>
                      {isAdmin && <><td className="font-medium text-txt">{r.user.name}</td><td className="text-txt-muted">{r.user.department}</td></>}
                      <td className="text-txt">{r.item.name}</td>
                      <td className="font-semibold">{r.qty}</td>
                      <td>{statusBadge(r.status)}</td>
                      <td className="text-txt-faint text-xs">{new Date(r.createdAt).toLocaleDateString('en-IN')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Recent Transactions */}
        <div className="col-span-1 data-card">
          <div className="px-5 py-4 border-b border-bdr flex items-center justify-between">
            <h3 className="text-sm font-semibold text-txt">Transactions</h3>
            <button className="text-xs text-accent hover:underline" onClick={() => navigate('/transactions')}>View all</button>
          </div>
          <div className="p-4 flex flex-col gap-2">
            {txns.length === 0 ? <EmptyState icon="fa-arrow-right-arrow-left" message="No transactions" /> : txns.map(t => (
              <div key={t.id} className="flex items-center justify-between py-2 border-b border-bdr/50 last:border-0">
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-semibold text-txt truncate">{t.item.name}</div>
                  <div className="text-[10px] text-txt-faint">{new Date(t.date).toLocaleDateString('en-IN')}</div>
                </div>
                <span className={`text-sm font-bold ${t.type === 'IN' ? 'text-success' : 'text-danger'}`}>
                  {t.type === 'IN' ? '+' : '-'}{t.qty}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
