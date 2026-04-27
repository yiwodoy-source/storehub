import React, { useEffect, useState } from 'react'
import { flagsApi } from '../api/client'
import { useToast } from '../hooks/useToast'
import { Spinner, ToastContainer } from '../components/ui'

const FLAG_DEFS = [
  { key: 'csvExport',  label: 'CSV Export',          desc: 'Download transactions as CSV',                       phase: 'Active' },
  { key: 'tooltips',   label: 'Contextual Tooltips',  desc: 'Helpful hover tips on key fields',                  phase: 'Active' },
  { key: 'reporting',  label: 'Reporting Dashboard',  desc: 'Charts, stockout predictions, month-over-month',    phase: 'Phase 3 ✓' },
  { key: 'barcode',    label: 'Barcode Scanning',     desc: 'Camera-based item lookup and quick issue',          phase: 'Phase 4' },
]

export function SettingsPage() {
  const { toasts, addToast, removeToast } = useToast()
  const [flags,   setFlags]   = useState<Record<string, boolean>>({})
  const [loading, setLoading] = useState(true)
  const [toggling, setToggling] = useState<string | null>(null)

  useEffect(() => {
    flagsApi.list()
      .then(setFlags)
      .catch(() => addToast('Failed to load flags', 'error'))
      .finally(() => setLoading(false))
  }, [])

  const toggle = async (key: string, current: boolean) => {
    setToggling(key)
    try {
      await flagsApi.update(key, !current)
      setFlags(f => ({ ...f, [key]: !current }))
      addToast(`${!current ? 'Enabled' : 'Disabled'}: ${FLAG_DEFS.find(d => d.key === key)?.label}`, 'info')
    } catch { addToast('Failed to update flag', 'error') }
    finally { setToggling(null) }
  }

  return (
    <div>
      <ToastContainer toasts={toasts} onRemove={removeToast} />
      <div className="data-card">
        <div className="px-5 py-4 border-b border-bdr">
          <h3 className="text-sm font-semibold text-txt">Feature Flags</h3>
          <p className="text-xs text-txt-faint mt-0.5">Toggle features without redeploying. Changes apply immediately for all users.</p>
        </div>
        <div className="px-5 py-4">
          {loading ? (
            <div className="flex justify-center py-8"><Spinner className="text-xl text-accent" /></div>
          ) : (
            FLAG_DEFS.map(d => {
              const on     = !!flags[d.key]
              const locked = d.phase === 'Phase 4'
              return (
                <div key={d.key} className="flag-toggle">
                  <div>
                    <div className="text-sm font-semibold text-txt">
                      {d.label}
                      <span className="text-[10px] font-normal text-txt-faint bg-bg-elevated px-2 py-0.5 rounded-md ml-2">{d.phase}</span>
                    </div>
                    <div className="text-xs text-txt-muted mt-0.5">{d.desc}</div>
                  </div>
                  <button
                    className={`flag-switch ${on ? 'on' : ''}`}
                    disabled={locked || toggling === d.key}
                    onClick={() => !locked && toggle(d.key, on)}
                    aria-label={`Toggle ${d.label}`}
                    role="switch"
                    aria-checked={on}
                    title={locked ? 'Not yet available' : undefined}
                  />
                </div>
              )
            })
          )}
        </div>
      </div>

      {/* About */}
      <div className="data-card mt-4">
        <div className="px-5 py-4 border-b border-bdr">
          <h3 className="text-sm font-semibold text-txt">System Info</h3>
        </div>
        <div className="px-5 py-4 grid grid-cols-2 gap-4">
          {[
            ['Stack',    'Node.js · Express · TypeScript · Prisma'],
            ['Database', 'PostgreSQL'],
            ['Auth',     'bcrypt + JWT + httpOnly cookies'],
            ['Frontend', 'React · TypeScript · Vite'],
            ['Version',  'v1.0.0'],
          ].map(([k, v]) => (
            <div key={k}>
              <div className="text-[10px] text-txt-faint uppercase mb-1">{k}</div>
              <div className="text-xs text-txt">{v}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
