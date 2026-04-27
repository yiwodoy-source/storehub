import React from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './hooks/useAuth'
import { useToast } from './hooks/useToast'
import { ToastContainer } from './components/ui'
import { Layout } from './components/layout/Layout'
import { LoginPage }     from './pages/LoginPage'
import { DashboardPage } from './pages/DashboardPage'

// Lazy-loaded pages (code splitting)
const InventoryPage    = React.lazy(() => import('./pages/InventoryPage').then(m => ({ default: m.InventoryPage })))
const RequestsPage     = React.lazy(() => import('./pages/RequestsPage').then(m => ({ default: m.RequestsPage })))
const IssuancePage     = React.lazy(() => import('./pages/IssuancePage').then(m => ({ default: m.IssuancePage })))
const TransactionsPage = React.lazy(() => import('./pages/TransactionsPage').then(m => ({ default: m.TransactionsPage })))
const UsersPage        = React.lazy(() => import('./pages/UsersPage').then(m => ({ default: m.UsersPage })))
const ReportingPage    = React.lazy(() => import('./pages/ReportingPage').then(m => ({ default: m.ReportingPage })))
const SettingsPage     = React.lazy(() => import('./pages/SettingsPage').then(m => ({ default: m.SettingsPage })))

function RequireAuth({ children, adminOnly = false }: { children: React.ReactNode; adminOnly?: boolean }) {
  const { user, loading } = useAuth()
  if (loading) return null
  if (!user)   return <Navigate to="/login" replace />
  if (adminOnly && user.role !== 'admin') return <Navigate to="/dashboard" replace />
  return <>{children}</>
}

function AppRoutes() {
  const { user, loading } = useAuth()
  const { toasts, addToast, removeToast } = useToast()

  if (loading) return null

  return (
    <>
      <ToastContainer toasts={toasts} onRemove={removeToast} />
      <Routes>
        <Route path="/login" element={user ? <Navigate to="/dashboard" replace /> : <LoginPage />} />

        <Route path="/" element={<RequireAuth><Layout><React.Suspense fallback={null}><DashboardPage /></React.Suspense></Layout></RequireAuth>}>
        </Route>

        <Route path="/dashboard" element={
          <RequireAuth><Layout><DashboardPage /></Layout></RequireAuth>
        } />

        <Route path="/inventory" element={
          <RequireAuth adminOnly><Layout>
            <React.Suspense fallback={null}><InventoryPage /></React.Suspense>
          </Layout></RequireAuth>
        } />

        <Route path="/requests" element={
          <RequireAuth><Layout>
            <React.Suspense fallback={null}><RequestsPage /></React.Suspense>
          </Layout></RequireAuth>
        } />

        <Route path="/issuance" element={
          <RequireAuth adminOnly><Layout>
            <React.Suspense fallback={null}><IssuancePage /></React.Suspense>
          </Layout></RequireAuth>
        } />

        <Route path="/transactions" element={
          <RequireAuth><Layout>
            <React.Suspense fallback={null}><TransactionsPage /></React.Suspense>
          </Layout></RequireAuth>
        } />

        <Route path="/users" element={
          <RequireAuth adminOnly><Layout>
            <React.Suspense fallback={null}><UsersPage /></React.Suspense>
          </Layout></RequireAuth>
        } />

        <Route path="/reporting" element={
          <RequireAuth adminOnly><Layout>
            <React.Suspense fallback={null}><ReportingPage /></React.Suspense>
          </Layout></RequireAuth>
        } />

        <Route path="/settings" element={
          <RequireAuth adminOnly><Layout>
            <React.Suspense fallback={null}><SettingsPage /></React.Suspense>
          </Layout></RequireAuth>
        } />

        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  )
}
