import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { Button } from '../components/ui'
import { AxiosError } from 'axios'

export function LoginPage() {
  const { login } = useAuth()
  const navigate  = useNavigate()
  const [empId,    setEmpId]    = useState('')
  const [password, setPassword] = useState('')
  const [error,    setError]    = useState('')
  const [loading,  setLoading]  = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!empId.trim() || !password) { setError('Enter both fields'); return }
    setError(''); setLoading(true)
    try {
      await login(empId.trim(), password)
      navigate('/dashboard')
    } catch (err) {
      const msg = (err as AxiosError<any>)?.response?.data?.message ?? 'Login failed'
      setError(msg)
    } finally { setLoading(false) }
  }

  const fill = (e: string, p: string) => { setEmpId(e); setPassword(p); setError('') }

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center">
      <div className="absolute inset-0 bg-bg overflow-hidden">
        <div className="login-blob" style={{ width: 400, height: 400, top: -100, left: -100, background: 'rgba(245,158,11,0.08)' }} />
        <div className="login-blob" style={{ width: 350, height: 350, bottom: -80, right: -80, background: 'rgba(56,189,248,0.06)' }} />
      </div>

      <div className="relative z-10 w-full max-w-md mx-4">
        <div className="bg-bg-card/80 backdrop-blur-xl border border-bdr rounded-2xl p-8 shadow-2xl">
          <div className="text-center mb-8">
            <div className="w-14 h-14 rounded-2xl bg-accent flex items-center justify-center mx-auto mb-4 shadow-lg shadow-accent/20">
              <i className="fas fa-warehouse text-bg text-xl" />
            </div>
            <h1 className="text-2xl font-bold text-txt tracking-tight">StoreHub</h1>
            <p className="text-sm text-txt-faint mt-1">Internal Inventory Management</p>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div>
              <label className="text-xs font-semibold text-txt-muted mb-1.5 block" htmlFor="empId">
                Employee ID
              </label>
              <input
                id="empId"
                type="text"
                className="form-input"
                placeholder="e.g. EMP101 or ADMIN01"
                value={empId}
                onChange={e => setEmpId(e.target.value.toUpperCase())}
                autoComplete="username"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-txt-muted mb-1.5 block" htmlFor="password">
                Password
              </label>
              <input
                id="password"
                type="password"
                className="form-input"
                placeholder="Enter password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                autoComplete="current-password"
              />
            </div>

            {error && <p className="text-xs text-danger px-1" role="alert">{error}</p>}

            <Button variant="primary" type="submit" loading={loading} className="w-full justify-center py-3 text-sm">
              <i className="fas fa-arrow-right-to-bracket text-xs" /> Sign In
            </Button>
          </form>

          <div className="mt-6 pt-5 border-t border-bdr">
            <div className="text-[10px] font-semibold text-txt-faint uppercase tracking-widest mb-3">Demo Accounts</div>
            <div className="flex flex-wrap gap-2">
              <button className="demo-chip" onClick={() => fill('ADMIN01', 'admin123')}>
                <i className="fas fa-shield-halved text-accent text-[10px]" /> Admin
              </button>
              <button className="demo-chip" onClick={() => fill('EMP101', 'pass123')}>
                <i className="fas fa-user text-[10px]" /> Priya
              </button>
              <button className="demo-chip" onClick={() => fill('EMP102', 'pass123')}>
                <i className="fas fa-user text-[10px]" /> Rahul
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
