import axios, { AxiosInstance, AxiosError } from 'axios'

// ── Types ────────────────────────────────────────────

export type Role   = 'admin' | 'employee'
export type Status = 'Pending' | 'Approved' | 'Issued' | 'Rejected' | 'Cancelled'
export type TxType = 'IN' | 'OUT'

export interface User {
  id: string; empId: string; name: string
  department: string; role: Role; active: boolean
  createdAt: string; _count?: { requests: number }
}

export interface Item {
  id: string; name: string; category: string; unit: string
  stock: number; reservedQty: number; minStock: number
  version: number; deletedAt: string | null; createdAt: string
}

export interface Request {
  id: string; qty: number; status: Status
  createdAt: string; updatedAt: string
  issuedAt: string | null
  user:     { id: string; name: string; empId: string; department: string }
  item:     { id: string; name: string; unit: string; stock: number; reservedQty: number; version: number }
  issuedBy: { id: string; name: string } | null
}

export interface Transaction {
  id: string; type: TxType; qty: number
  reference: string | null; date: string
  item: { id: string; name: string; category: string; unit: string }
  user: { id: string; name: string; empId: string; department: string } | null
}

export interface Paginated<T> {
  items: T[]; total: number; page: number
  limit: number; pages: number; hasNext: boolean; hasPrev: boolean
}

export interface AuthResponse {
  accessToken: string
  user: { id: string; empId: string; name: string; role: Role; department: string }
}

export interface DashboardStats {
  totalItems: number; activeItems: number; lowStockItems: number
  outOfStockItems: number; totalStock: number
  pendingRequests: number; approvedRequests: number
}

export interface ConsumptionData {
  byDepartment: { department: string; qty: number }[]
  topItems:     { name: string; qty: number }[]
  period:       string
}

export interface StockoutRisk {
  id: string; name: string; category: string; unit: string
  stock: number; daysLeft: number; rate: number
  status: 'critical' | 'warning' | 'ok'
}

export interface PeriodComparison {
  thisMonth: { qty: number; txns: number; requests: number; issued: number }
  lastMonth: { qty: number; txns: number; requests: number; issued: number }
  changePct: number
}

// ── API client setup ─────────────────────────────────

let _accessToken: string | null = null
let _refreshPromise: Promise<string> | null = null

export function setAccessToken(token: string | null) { _accessToken = token }
export function getAccessToken() { return _accessToken }

const http: AxiosInstance = axios.create({
  baseURL:         '/api/v1',
  withCredentials: true,
  timeout:         15000,
})

// Attach access token to every request
http.interceptors.request.use(config => {
  if (_accessToken) config.headers.Authorization = `Bearer ${_accessToken}`
  return config
})

// Auto-refresh on 401
http.interceptors.response.use(
  res => res,
  async (error: AxiosError) => {
    const original = error.config as any
    if (error.response?.status === 401 && !original._retry) {
      original._retry = true
      try {
        if (!_refreshPromise) {
          _refreshPromise = axios
            .post<{ success: boolean; data: { accessToken: string } }>('/api/v1/auth/refresh', {}, { withCredentials: true })
            .then(r => r.data.data.accessToken)
            .finally(() => { _refreshPromise = null })
        }
        const newToken = await _refreshPromise
        setAccessToken(newToken)
        original.headers.Authorization = `Bearer ${newToken}`
        return http(original)
      } catch {
        setAccessToken(null)
        window.dispatchEvent(new Event('auth:logout'))
      }
    }
    return Promise.reject(error)
  }
)

function unwrap<T>(res: { data: { data: T } }): T { return res.data.data }

// ── Auth ─────────────────────────────────────────────
export const authApi = {
  login:   (empId: string, password: string) => http.post<any>('/auth/login', { empId, password }).then(unwrap<AuthResponse>),
  logout:  () => http.post('/auth/logout'),
  refresh: () => http.post<any>('/auth/refresh').then(unwrap<{ accessToken: string }>),
  me:      () => http.get<any>('/auth/me').then(unwrap<User>),
}

// ── Items ─────────────────────────────────────────────
export const itemsApi = {
  list:       (params?: Record<string, string>) => http.get<any>('/items', { params }).then(unwrap<Paginated<Item>>),
  categories: () => http.get<any>('/items/categories').then(unwrap<string[]>),
  get:        (id: string) => http.get<any>(`/items/${id}`).then(unwrap<Item>),
  create:     (data: Partial<Item> & { password?: string }) => http.post<any>('/items', data).then(unwrap<Item>),
  update:     (id: string, data: Partial<Item>) => http.patch<any>(`/items/${id}`, data).then(unwrap<Item>),
  delete:     (id: string) => http.delete(`/items/${id}`),
  restock:    (id: string, qty: number, reference?: string) => http.post<any>(`/items/${id}/restock`, { qty, reference }).then(unwrap<Item>),
}

// ── Requests ──────────────────────────────────────────
export const requestsApi = {
  list:         (params?: Record<string, string>) => http.get<any>('/requests', { params }).then(unwrap<Paginated<Request>>),
  pendingCount: () => http.get<any>('/requests/pending-count').then(unwrap<{ count: number }>),
  get:          (id: string) => http.get<any>(`/requests/${id}`).then(unwrap<Request>),
  create:       (data: { itemId: string; qty: number; userId?: string }) => http.post<any>('/requests', data).then(unwrap<Request>),
  approve:      (id: string) => http.post<any>(`/requests/${id}/approve`).then(unwrap<Request>),
  reject:       (id: string) => http.post<any>(`/requests/${id}/reject`).then(unwrap<Request>),
  cancel:       (id: string) => http.post<any>(`/requests/${id}/cancel`).then(unwrap<Request>),
  issue:        (id: string, expectedVersion: number) => http.post<any>(`/requests/${id}/issue`, { expectedVersion }).then(unwrap<Request>),
}

// ── Transactions ──────────────────────────────────────
export const transactionsApi = {
  list:   (params?: Record<string, string>) => http.get<any>('/transactions', { params }).then(unwrap<Paginated<Transaction> & { summary: any }>),
  export: () => http.get('/transactions/export', { responseType: 'blob' }),
}

// ── Users ─────────────────────────────────────────────
export const usersApi = {
  list:          (params?: Record<string, string>) => http.get<any>('/users', { params }).then(unwrap<Paginated<User>>),
  get:           (id: string) => http.get<any>(`/users/${id}`).then(unwrap<User>),
  create:        (data: any) => http.post<any>('/users', data).then(unwrap<User>),
  update:        (id: string, data: any) => http.patch<any>(`/users/${id}`, data).then(unwrap<User>),
  resetPassword: (id: string, password: string) => http.post(`/users/${id}/reset-password`, { password }),
  toggleActive:  (id: string) => http.post<any>(`/users/${id}/toggle-active`).then(unwrap<User>),
}

// ── Reporting ─────────────────────────────────────────
export const reportingApi = {
  dashboard:        () => http.get<any>('/reporting/dashboard').then(unwrap<DashboardStats>),
  consumption:      (period: string) => http.get<any>('/reporting/consumption', { params: { period } }).then(unwrap<ConsumptionData>),
  stockoutRisk:     () => http.get<any>('/reporting/stockout-risk').then(unwrap<StockoutRisk[]>),
  periodComparison: () => http.get<any>('/reporting/period-comparison').then(unwrap<PeriodComparison>),
}

// ── Flags ─────────────────────────────────────────────
export const flagsApi = {
  list:   () => http.get<any>('/flags').then(unwrap<Record<string, boolean>>),
  update: (key: string, enabled: boolean) => http.patch<any>(`/flags/${key}`, { enabled }),
}

export default http
