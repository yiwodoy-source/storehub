import React, { useEffect, useState, useCallback } from 'react'
import { usersApi, type User } from '../api/client'
import { useAuth } from '../hooks/useAuth'
import { useToast } from '../hooks/useToast'
import { Button, Modal, Confirm, EmptyState, Spinner, Field, ToastContainer } from '../components/ui'

const DEPARTMENTS = ['Engineering','Marketing','HR','Finance','Operations','Sales','Admin']

function UserFormModal({ user, onSave, onClose, loading }: { user?: User; onSave: (d: any) => Promise<void>; onClose: () => void; loading: boolean }) {
  const [form, setForm] = useState({
    empId:      user?.empId      ?? '',
    name:       user?.name       ?? '',
    department: user?.department ?? '',
    role:       user?.role       ?? 'employee',
    password:   '',
  })
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm(f => ({ ...f, [k]: e.target.value }))

  return (
    <Modal open onClose={onClose} title={user ? `Edit — ${user.empId}` : 'Add Employee'}>
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Full Name" htmlFor="uf-name">
            <input id="uf-name" className="form-input" value={form.name} onChange={set('name')} placeholder="Full name" />
          </Field>
          {!user && (
            <Field label="Employee ID" htmlFor="uf-empid">
              <input id="uf-empid" className="form-input" value={form.empId}
                onChange={e => setForm(f => ({ ...f, empId: e.target.value.toUpperCase() }))}
                placeholder="EMP109" style={{ textTransform: 'uppercase' }} />
            </Field>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Department" htmlFor="uf-dept">
            <select id="uf-dept" className="form-input" value={form.department} onChange={set('department')}>
              <option value="">Select</option>
              {DEPARTMENTS.map(d => <option key={d} value={d}>{d}</option>)}
            </select>
          </Field>
          <Field label="Role" htmlFor="uf-role">
            <select id="uf-role" className="form-input" value={form.role} onChange={set('role')}>
              <option value="employee">Employee</option>
              <option value="admin">Admin</option>
            </select>
          </Field>
        </div>
        {!user && (
          <Field label="Password" htmlFor="uf-pw" hint="Minimum 6 characters">
            <input id="uf-pw" type="text" className="form-input" value={form.password} onChange={set('password')} defaultValue="pass123" />
          </Field>
        )}
        <div className="flex justify-end gap-2 mt-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={loading} onClick={() => onSave(form)}>
            {user ? 'Save Changes' : 'Add Employee'}
          </Button>
        </div>
      </div>
    </Modal>
  )
}

function ResetPasswordModal({ user, onSave, onClose, loading }: { user: User; onSave: (pw: string) => Promise<void>; onClose: () => void; loading: boolean }) {
  const [pw, setPw] = useState('')
  return (
    <Modal open onClose={onClose} title="Reset Password">
      <p className="text-xs text-txt-muted mb-5">{user.name} ({user.empId})</p>
      <Field label="New Password" htmlFor="rp-pw" hint="Minimum 6 characters">
        <input id="rp-pw" type="text" className="form-input" value={pw} onChange={e => setPw(e.target.value)} />
      </Field>
      <div className="flex justify-end gap-2 mt-4">
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button variant="primary" loading={loading} onClick={() => onSave(pw)}>Reset Password</Button>
      </div>
    </Modal>
  )
}

export function UsersPage() {
  const { user: self } = useAuth()
  const { toasts, addToast, removeToast } = useToast()
  const [users,   setUsers]   = useState<User[]>([])
  const [loading, setLoading] = useState(true)
  const [saving,  setSaving]  = useState(false)
  const [page,    setPage]    = useState(1)
  const [total,   setTotal]   = useState(0)
  const [pages,   setPages]   = useState(1)

  const [addOpen,    setAddOpen]    = useState(false)
  const [editUser,   setEditUser]   = useState<User | null>(null)
  const [resetUser,  setResetUser]  = useState<User | null>(null)
  const [toggleUser, setToggleUser] = useState<User | null>(null)

  const load = useCallback(async (p = 1) => {
    setLoading(true)
    try {
      const data = await usersApi.list({ page: String(p), limit: '20' })
      setUsers(data.items); setTotal(data.total); setPages(data.pages); setPage(data.page)
    } finally { setLoading(false) }
  }, [])

  useEffect(() => { load() }, [load])

  const handleAdd = async (data: any) => {
    setSaving(true)
    try {
      await usersApi.create(data)
      addToast(`${data.name} added`)
      setAddOpen(false); load(1)
    } catch (e: any) { addToast(e?.response?.data?.message ?? 'Failed', 'error') }
    finally { setSaving(false) }
  }

  const handleEdit = async (data: any) => {
    if (!editUser) return
    setSaving(true)
    try {
      await usersApi.update(editUser.id, data)
      addToast('Updated')
      setEditUser(null); load(page)
    } catch (e: any) { addToast(e?.response?.data?.message ?? 'Failed', 'error') }
    finally { setSaving(false) }
  }

  const handleReset = async (pw: string) => {
    if (!resetUser) return
    setSaving(true)
    try {
      await usersApi.resetPassword(resetUser.id, pw)
      addToast('Password reset')
      setResetUser(null)
    } catch (e: any) { addToast(e?.response?.data?.message ?? 'Failed', 'error') }
    finally { setSaving(false) }
  }

  const handleToggle = async () => {
    if (!toggleUser) return
    setSaving(true)
    try {
      const u = await usersApi.toggleActive(toggleUser.id)
      addToast(`${u.name} ${u.active ? 'activated' : 'deactivated'}`, 'info')
      setToggleUser(null); load(page)
    } catch (e: any) { addToast(e?.response?.data?.message ?? 'Failed', 'error'); setToggleUser(null) }
    finally { setSaving(false) }
  }

  return (
    <div>
      <ToastContainer toasts={toasts} onRemove={removeToast} />
      <div className="flex items-center justify-between mb-4">
        <span className="text-xs text-txt-faint">{total} user{total !== 1 ? 's' : ''}</span>
        <Button variant="primary" onClick={() => setAddOpen(true)}>
          <i className="fas fa-user-plus text-xs" /> Add Employee
        </Button>
      </div>

      <div className="data-card overflow-hidden">
        <div className="overflow-x-auto">
          {loading ? (
            <div className="flex justify-center py-16"><Spinner className="text-2xl text-accent" /></div>
          ) : users.length === 0 ? (
            <EmptyState icon="fa-users" message="No users found" />
          ) : (
            <table className="data-table">
              <thead><tr>
                <th scope="col">Emp ID</th>
                <th scope="col">Name</th>
                <th scope="col">Department</th>
                <th scope="col">Role</th>
                <th scope="col">Status</th>
                <th scope="col">Requests</th>
                <th scope="col">Actions</th>
              </tr></thead>
              <tbody>
                {users.map(u => {
                  const isSelf = u.id === self?.id
                  return (
                    <tr key={u.id}>
                      <td className="font-mono text-xs text-txt-faint">{u.empId}</td>
                      <td className="font-medium text-txt">{u.name}{isSelf && <span className="text-[10px] text-accent ml-2">(you)</span>}</td>
                      <td className="text-txt-muted">{u.department}</td>
                      <td><span className={`badge badge-${u.role}`}>{u.role === 'admin' ? 'Admin' : 'Employee'}</span></td>
                      <td><span className={`badge badge-${u.active ? 'active' : 'inactive'}`}>{u.active ? 'Active' : 'Inactive'}</span></td>
                      <td className="text-txt-muted">{u._count?.requests ?? 0}</td>
                      <td>
                        <div className="flex items-center gap-1">
                          <Button size="icon" variant="ghost" aria-label="Edit" onClick={() => setEditUser(u)}>
                            <i className="fas fa-pen text-xs" />
                          </Button>
                          <Button size="icon" variant="ghost" aria-label="Reset password" onClick={() => setResetUser(u)}>
                            <i className="fas fa-key text-xs" />
                          </Button>
                          {!isSelf && (
                            <Button size="icon" variant="ghost" aria-label={u.active ? 'Deactivate' : 'Activate'} onClick={() => setToggleUser(u)}>
                              <i className={`fas ${u.active ? 'fa-ban text-danger' : 'fa-check text-success'} text-xs`} />
                            </Button>
                          )}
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
              <button className="pg-btn" disabled={page <= 1} onClick={() => load(page - 1)}><i className="fas fa-chevron-left text-[10px]" /></button>
              <button className="pg-btn" disabled={page >= pages} onClick={() => load(page + 1)}><i className="fas fa-chevron-right text-[10px]" /></button>
            </div>
          </div>
        )}
      </div>

      {addOpen   && <UserFormModal onSave={handleAdd}  onClose={() => setAddOpen(false)}   loading={saving} />}
      {editUser  && <UserFormModal user={editUser} onSave={handleEdit} onClose={() => setEditUser(null)} loading={saving} />}
      {resetUser && <ResetPasswordModal user={resetUser} onSave={handleReset} onClose={() => setResetUser(null)} loading={saving} />}
      <Confirm
        open={!!toggleUser}
        onClose={() => setToggleUser(null)}
        onConfirm={handleToggle}
        loading={saving}
        title={toggleUser?.active ? 'Deactivate user?' : 'Activate user?'}
        description={`${toggleUser?.name} will be ${toggleUser?.active ? 'blocked from logging in' : 'able to log in again'}.`}
        confirmLabel={toggleUser?.active ? 'Deactivate' : 'Activate'}
        confirmVariant={toggleUser?.active ? 'danger' : 'success'}
      />
    </div>
  )
}
