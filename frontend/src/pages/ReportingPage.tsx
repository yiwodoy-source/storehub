import React, { useEffect, useState, useRef, useCallback } from 'react'
import { Chart, registerables } from 'chart.js'
import { reportingApi, type ConsumptionData, type StockoutRisk, type PeriodComparison } from '../api/client'
import { Spinner, Button } from '../components/ui'

Chart.register(...registerables)
Chart.defaults.color       = '#8892a8'
Chart.defaults.borderColor = '#2d3348'
Chart.defaults.font.family = 'Space Grotesk'

type Period = '7d' | '30d' | '90d' | 'all'

export function ReportingPage() {
  const [period,     setPeriod]     = useState<Period>('30d')
  const [loading,    setLoading]    = useState(true)
  const [consumption,setConsumption]= useState<ConsumptionData | null>(null)
  const [risk,       setRisk]       = useState<StockoutRisk[]>([])
  const [comparison, setComparison] = useState<PeriodComparison | null>(null)

  const deptRef  = useRef<HTMLCanvasElement>(null)
  const itemsRef = useRef<HTMLCanvasElement>(null)
  const deptChart  = useRef<Chart | null>(null)
  const itemsChart = useRef<Chart | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [c, r, p] = await Promise.all([
        reportingApi.consumption(period),
        reportingApi.stockoutRisk(),
        reportingApi.periodComparison(),
      ])
      setConsumption(c); setRisk(r); setComparison(p)
    } finally { setLoading(false) }
  }, [period])

  useEffect(() => { load() }, [load])

  // Build / rebuild charts when data arrives
  useEffect(() => {
    if (!consumption || loading) return
    const palette = ['#f59e0b','#10b981','#38bdf8','#f43f5e','#a78bfa','#fb923c','#34d399']
    const tooltipDefaults = { backgroundColor: '#22263a', titleColor: '#e2e8f0', bodyColor: '#8892a8', borderColor: '#2d3348', borderWidth: 1, padding: 10, cornerRadius: 8 }

    // Dept chart
    if (deptRef.current) {
      deptChart.current?.destroy()
      deptChart.current = new Chart(deptRef.current, {
        type: 'bar',
        data: {
          labels: consumption.byDepartment.map(d => d.department),
          datasets: [{ label: 'Units Issued', data: consumption.byDepartment.map(d => d.qty), backgroundColor: palette, borderRadius: 6, borderSkipped: false }],
        },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: tooltipDefaults }, scales: { x: { grid: { display: false }, ticks: { color: '#5a6380' } }, y: { beginAtZero: true, grid: { color: 'rgba(45,51,72,0.5)' }, ticks: { color: '#5a6380' } } } },
      })
    }

    // Items chart
    if (itemsRef.current) {
      itemsChart.current?.destroy()
      itemsChart.current = new Chart(itemsRef.current, {
        type: 'bar',
        data: {
          labels: consumption.topItems.map(i => i.name.length > 22 ? i.name.slice(0, 22) + '…' : i.name),
          datasets: [{ label: 'Units Issued', data: consumption.topItems.map(i => i.qty), backgroundColor: 'rgba(56,189,248,0.65)', borderRadius: 6, borderSkipped: false }],
        },
        options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: tooltipDefaults }, scales: { x: { beginAtZero: true, grid: { color: 'rgba(45,51,72,0.5)' }, ticks: { color: '#5a6380' } }, y: { grid: { display: false }, ticks: { color: '#8892a8' } } } },
      })
    }

    return () => { deptChart.current?.destroy(); itemsChart.current?.destroy() }
  }, [consumption, loading])

  const PERIODS: { label: string; value: Period }[] = [
    { label: '7 Days', value: '7d' },
    { label: '30 Days', value: '30d' },
    { label: '90 Days', value: '90d' },
    { label: 'All Time', value: 'all' },
  ]

  return (
    <div>
      {/* Controls */}
      <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs text-txt-faint">Period:</span>
          {PERIODS.map(p => (
            <button key={p.value} className={`period-pill ${period === p.value ? 'active' : ''}`} onClick={() => setPeriod(p.value)}>
              {p.label}
            </button>
          ))}
        </div>
        <Button variant="ghost" size="sm" onClick={load}>
          <i className="fas fa-rotate text-xs" /> Refresh
        </Button>
      </div>

      {loading ? (
        <div className="flex justify-center py-20"><Spinner className="text-2xl text-accent" /></div>
      ) : (
        <>
          {/* Charts */}
          <div className="grid grid-cols-2 gap-4 mb-4 chart-grid">
            <div className="chart-card">
              <h4 className="text-sm font-semibold text-txt mb-4 flex items-center gap-2">
                <i className="fas fa-building text-accent text-xs" /> Consumption by Department
              </h4>
              <div style={{ height: 280 }}><canvas ref={deptRef} /></div>
            </div>
            <div className="chart-card">
              <h4 className="text-sm font-semibold text-txt mb-4 flex items-center gap-2">
                <i className="fas fa-ranking-star text-accent text-xs" /> Top Consumed Items
              </h4>
              <div style={{ height: 280 }}><canvas ref={itemsRef} /></div>
            </div>
          </div>

          {/* Bottom row */}
          <div className="grid grid-cols-3 gap-4">
            {/* Stockout risk */}
            <div className="data-card col-span-2">
              <div className="px-5 py-4 border-b border-bdr flex items-center justify-between">
                <h3 className="text-sm font-semibold text-txt">
                  <i className="fas fa-triangle-exclamation text-accent text-xs mr-1" /> Stockout Risk
                </h3>
                <span className="text-[10px] text-txt-faint">Based on daily consumption rate</span>
              </div>
              <div className="px-5 py-3">
                {risk.length === 0 ? (
                  <div className="text-center py-8 text-txt-faint text-sm">No risk data — need more transaction history</div>
                ) : risk.map(r => {
                  const pct   = Math.min(100, Math.max(0, 100 - r.daysLeft * 4))
                  const color = r.status === 'critical' ? '#f43f5e' : r.status === 'warning' ? '#f59e0b' : '#10b981'
                  return (
                    <div key={r.id} className="risk-row">
                      <div className="w-44 flex-shrink-0 min-w-0">
                        <div className="text-xs font-semibold text-txt truncate">{r.name}</div>
                        <div className="text-[10px] text-txt-faint">{r.stock} {r.unit} left · {r.rate}/day</div>
                      </div>
                      <div className="risk-bar flex-1">
                        <div className="risk-bar-fill" style={{ width: `${pct}%`, background: color }} />
                      </div>
                      <div className="w-24 text-right flex-shrink-0">
                        <span className="text-xs font-bold" style={{ color }}>{r.daysLeft}d left</span>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Period comparison */}
            {comparison && (
              <div className="data-card">
                <div className="px-5 py-4 border-b border-bdr">
                  <h3 className="text-sm font-semibold text-txt">Month over Month</h3>
                  <p className="text-[10px] text-txt-faint mt-0.5">This month vs. last month</p>
                </div>
                <div className="p-5">
                  <div className="flex items-end gap-3 mb-4">
                    <span className="text-3xl font-bold text-txt">{comparison.thisMonth.qty.toLocaleString()}</span>
                    <span className="text-sm text-txt-muted mb-1">units</span>
                  </div>
                  <div className="flex items-center gap-2 mb-4">
                    <i className={`fas ${comparison.changePct > 0 ? 'fa-arrow-up text-danger' : comparison.changePct < 0 ? 'fa-arrow-down text-success' : 'fa-minus text-txt-muted'} text-xs`} />
                    <span className={`text-sm font-semibold ${comparison.changePct > 0 ? 'text-danger' : comparison.changePct < 0 ? 'text-success' : 'text-txt-muted'}`}>
                      {comparison.changePct > 0 ? '+' : ''}{comparison.changePct}%
                    </span>
                    <span className="text-xs text-txt-faint">vs last month ({comparison.lastMonth.qty.toLocaleString()})</span>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    {[
                      { label: 'This Month', data: comparison.thisMonth },
                      { label: 'Last Month', data: comparison.lastMonth },
                    ].map(({ label, data }) => (
                      <div key={label} className="bg-bg-elevated rounded-lg p-3">
                        <div className="text-[10px] text-txt-faint uppercase mb-1">{label}</div>
                        <div className="text-sm font-bold text-txt">{data.issued} issued</div>
                        <div className="text-[10px] text-txt-faint">{data.requests} requests</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
