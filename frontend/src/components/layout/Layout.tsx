import React, { useState, useEffect } from 'react'
import { useNavigate, useLocation, Link } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { requestsApi } from '../../api/client'

interface NavItem {
  path:    string
  icon:    string
  label:   string
  badge?:  boolean
  adminOnly?: boolean
}

const NAV: NavItem[] = [
  { path: '/dashboard',    icon: 'fa-chart-pie',              label: 'Dashboard' },
  { path: '/inventory',    icon: 'fa-boxes-stacked',          label: 'Inventory',        adminOnly: true },
  { path: '/requests',     icon: 'fa-clipboard-list',         label: 'Requests' },
  { path: '/issuance',     icon: 'fa-hand-holding-box',       label: 'Issuance',         adminOnly: true, badge: true },
  { path: '/transactions', icon: 'fa-arrow-right-arrow-left', label: 'Transactions' },
  { path: '/reporting',    icon: 'fa-chart-bar',              label: 'Reporting',        adminOnly: true },
  { path: '/users',        icon: 'fa-users-gear',             label: 'User Management',  adminOnly: true },
  { path: '/settings',     icon: 'fa-sliders',                label: 'Settings',         adminOnly: true },
]

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, logout, isAdmin } = useAuth()
  const navigate  = useNavigate()
  const location  = useLocation()
  const [pendingCount, setPendingCount] = useState(0)
  const [sidebarOpen, setSidebarOpen]  = useState(false)

  useEffect(() => {
    if (!isAdmin) return
    const load = () => requestsApi.pendingCount().then(r => setPendingCount(r.count)).catch(() => {})
    load()
    const interval = setInterval(load, 30000)
    return () => clearInterval(interval)
  }, [isAdmin])

  const visibleNav = NAV.filter(n => !n.adminOnly || isAdmin)
  const initials   = user?.name.split(' ').map(w => w[0]).join('') ?? ''

  const handleLogout = async () => {
    await logout()
    navigate('/login')
  }

  return (
    <div className="flex min-h-screen relative z-10">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div className="sidebar-overlay show" onClick={() => setSidebarOpen(false)} />
      )}

      {/* Sidebar */}
      <aside className={`sidebar w-[250px] bg-bg-card border-r border-bdr flex flex-col fixed top-0 left-0 h-screen z-[500] ${sidebarOpen ? 'open' : ''}`}>
        <div className="p-5 border-b border-bdr">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-accent flex items-center justify-center">
              <i className="fas fa-warehouse text-bg text-sm" />
            </div>
            <div>
              <div className="text-base font-bold text-txt tracking-tight">StoreHub</div>
              <div className="text-[10px] text-txt-faint font-medium tracking-wide uppercase">
                {isAdmin ? 'Admin Panel' : 'Employee Portal'}
              </div>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 flex flex-col gap-1 overflow-y-auto">
          {visibleNav.map(item => {
            const active = location.pathname === item.path
            return (
              <Link
                key={item.path}
                to={item.path}
                className={`nav-item ${active ? 'active' : ''}`}
                onClick={() => setSidebarOpen(false)}
              >
                <i className={`fas ${item.icon}`} />
                <span>{item.label}</span>
                {item.badge && pendingCount > 0 && (
                  <span className="ml-auto bg-danger text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                    {pendingCount}
                  </span>
                )}
              </Link>
            )
          })}
        </nav>

        <div className="p-4 border-t border-bdr">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-bg-elevated flex items-center justify-center text-xs font-bold text-accent">
              {initials}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-xs font-semibold text-txt truncate">{user?.name}</div>
              <div className="text-[10px] text-txt-faint">{user?.department} · {user?.empId}</div>
            </div>
            <button className="btn btn-ghost btn-icon btn-sm" onClick={handleLogout} aria-label="Sign out">
              <i className="fas fa-right-from-bracket text-xs" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <main className="main-content flex-1 ml-[250px] min-h-screen">
        <header className="sticky top-0 z-50 bg-bg/80 backdrop-blur-xl border-b border-bdr px-6 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button className="mobile-toggle btn-icon btn-ghost hidden" onClick={() => setSidebarOpen(v => !v)} aria-label="Toggle menu">
              <i className="fas fa-bars" />
            </button>
          </div>
          <div className="flex items-center gap-3">
            {isAdmin && (
              <div className="relative">
                <input
                  type="text"
                  className="form-input pl-9 w-[200px]"
                  placeholder="Search items... (Ctrl+K)"
                  aria-label="Search inventory"
                  onFocus={() => navigate('/inventory')}
                />
                <i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-txt-faint text-xs" />
              </div>
            )}
          </div>
        </header>

        <div className="p-6" id="mainContent">
          {children}
        </div>
      </main>
    </div>
  )
}
