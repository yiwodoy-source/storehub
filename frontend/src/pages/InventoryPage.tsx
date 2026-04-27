import React, { useEffect, useState, useCallback } from 'react'
import { itemsApi, type Item } from '../api/client'
import { Button, Modal, Confirm, EmptyState, Spinner, Field, statusBadge } from '../components/ui'
import { useToast } from '../hooks/useToast'
import { ToastContainer } from '../components/ui'

// ── Helpers ──────────────────────────────────────────
function isLow(item: Item)  { return item.stock > 0 && item.stock <= item.minStock }
function isOut(item: Item)  { return item.stock === 0 }
function stockColor(item: Item) {
  return isOut(item) ? '#f43f5e' : isLow(item) ? '#f59e0b' : '#10b981'
}
function stockLabel(item: Item) {
  if (isOut(item)) return { label: 'Out of Stock', cls: 'badge-low' }
  if (isLow(item)) return { label: 'Low Stock',    cls: 'badge-low' }
  return               { label: 'In Stock',        cls: 'badge-ok'  }
}

// ── Add / Edit Modal ──────────────────────────────────
interface ItemFormProps {
  item?:     Item
  cats:      string[]
  onSave:    (data: any) => Promise<void>
  onClose:   () => void
  loading:   boolean
}

function ItemFormModal({ item, cats, onSave, onClose, loading }: ItemFormProps) {
  const [form, setForm] = useState({
    name:     item?.name     ?? '',
    category: item?.category ?? '',
    unit:     item?.unit     ?? '',
    stock:    item?.stock    ?? 0,
    minStock: item?.minStock ?? 10,
  })
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm(f => ({ ...f, [k]: e.target.type === 'number' ? Number(e.target.value) : e.target.value }))

  return (
    <Modal open onClose={onClose} title={item ? `Edit — ${item.id.slice(0, 8)}` : 'Add New Item'}>
      <div className="flex flex-col gap-4">
        <Field label="Name" htmlFor="f-name">
          <input id="f-name" className="form-input" value={form.name} onChange={set('name')} placeholder="Blue Gel Pen" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Category" htmlFor="f-cat">
            <input id="f-cat" className="form-input" value={form.category} onChange={set('category')} list="cat-list" placeholder="Stationery" />
            <datalist id="cat-list">{cats.map(c => <option key={c} value={c} />)}</datalist>
          </Field>
          <Field label="Unit" htmlFor="f-unit">
            <input id="f-unit" className="form-input" value={form.unit} onChange={set('unit')} placeholder="pcs" />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {!item && (
            <Field label="Initial Stock" htmlFor="f-stock">
              <input id="f-stock" type="number" min={0} className="form-input" value={form.stock} onChange={set('stock')} />
            </Field>
          )}
          <Field label="Min Stock" htmlFor="f-min">
            <input id="f-min" type="number" min={0} className="form-input" value={form.minStock} onChange={set('minStock')} />
          </Field>
        </div>
        <div className="flex justify-end gap-2 mt-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={loading} onClick={() => onSave(form)}>
            {item ? 'Save Changes' : 'Add Item'}
          </Button>
        </div>
      </div>
    </Modal>
  )
}

// ── Restock Modal ─────────────────────────────────────
function RestockModal({ item, onSave, onClose, loading }: { item: Item; onSave: (qty: number, ref: string) => Promise<void>; onClose: () => void; loading: boolean }) {
  const [qty, setQty] = useState(10)
  const [ref, setRef] = useState('')
  return (
    <Modal open onClose={onClose} title="Restock">
      <p className="text-xs text-txt-muted mb-5">
        {item.name} — <strong className="text-txt">{item.stock} {item.unit}</strong> (v{item.version})
      </p>
      <div className="flex flex-col gap-4">
        <Field label="Quantity" htmlFor="rs-qty">
          <input id="rs-qty" type="number" min={1} className="form-input" value={qty} onChange={e => setQty(Number(e.target.value))} />
        </Field>
        <Field label="Reference" htmlFor="rs-ref">
          <input id="rs-ref" className="form-input" value={ref} onChange={e => setRef(e.target.value)} placeholder="PO #1234" />
        </Field>
        <div className="flex justify-end gap-2 mt-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="success" loading={loading} onClick={() => onSave(qty, ref)}>Add Stock</Button>
        </div>
      </div>
    </Modal>
  )
}

// ── Main page ─────────────────────────────────────────
export function InventoryPage() {
  const { toasts, addToast, removeToast } = useToast()
  const [items,   setItems]   = useState<Item[]>([])
  const [cats,    setCats]    = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [page,    setPage]    = useState(1)
  const [total,   setTotal]   = useState(0)
  const [pages,   setPages]   = useState(1)

  // Filters
  const [catFilter,   setCatFilter]   = useState('all')
  const [stockFilter, setStockFilter] = useState('all')
  const [search,      setSearch]      = useState('')

  // Modals
  const [addOpen,     setAddOpen]     = useState(false)
  const [editItem,    setEditItem]    = useState<Item | null>(null)
  const [restockItem, setRestockItem] = useState<Item | null>(null)
  const [deleteItem,  setDeleteItem]  = useState<Item | null>(null)
  const [saving,      setSaving]      = useState(false)

  const load = useCallback(async (p = 1) => {
    setLoading(true)
    try {
      const params: Record<string, string> = { page: String(p), limit: '20' }
      if (catFilter   !== 'all') params.category = catFilter
      if (stockFilter !== 'all') params.stock    = stockFilter
      if (search.trim())         params.search   = search.trim()
      const data = await itemsApi.list(params)
      setItems(data.items)
      setTotal(data.total)
      setPages(data.pages)
      setPage(data.page)
    } finally { setLoading(false) }
  }, [catFilter, stockFilter, search])

  useEffect(() => { load(1) }, [load])

  useEffect(() => {
    itemsApi.categories().then(setCats).catch(() => {})
  }, [])

  const handleAdd = async (data: any) => {
    setSaving(true)
    try {
      await itemsApi.create(data)
      addToast(`"${data.name}" added`)
      setAddOpen(false)
      load(1)
    } catch (e: any) {
      addToast(e?.response?.data?.message ?? 'Failed to add item', 'error')
    } finally { setSaving(false) }
  }

  const handleEdit = async (data: any) => {
    if (!editItem) return
    setSaving(true)
    try {
      await itemsApi.update(editItem.id, data)
      addToast('Item updated')
      setEditItem(null)
      load(page)
    } catch (e: any) {
      addToast(e?.response?.data?.message ?? 'Failed to update', 'error')
    } finally { setSaving(false) }
  }

  const handleRestock = async (qty: number, ref: string) => {
    if (!restockItem) return
    setSaving(true)
    try {
      await itemsApi.restock(restockItem.id, qty, ref)
      addToast(`Added ${qty} ${restockItem.unit}`)
      setRestockItem(null)
      load(page)
    } catch (e: any) {
      addToast(e?.response?.data?.message ?? 'Restock failed', 'error')
    } finally { setSaving(false) }
  }

  const handleDelete = async () => {
    if (!deleteItem) return
    setSaving(true)
    try {
      await itemsApi.delete(deleteItem.id)
      addToast(`"${deleteItem.name}" removed`, 'info')
      setDeleteItem(null)
      load(1)
    } catch (e: any) {
      addToast(e?.response?.data?.message ?? 'Delete failed', 'error')
      setDeleteItem(null)
    } finally { setSaving(false) }
  }

  return (
    <div>
      <ToastContainer toasts={toasts} onRemove={removeToast} />

      {/* Filters + Add */}
      <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="relative">
            <input className="form-input pl-8 w-[200px]" placeholder="Search items…" value={search}
              onChange={e => { setSearch(e.target.value); setPage(1) }} />
            <i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-txt-faint text-xs" />
          </div>
          <select className="form-input w-[150px]" value={catFilter} onChange={e => { setCatFilter(e.target.value); setPage(1) }}>
            <option value="all">All Categories</option>
            {cats.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          <select className="form-input w-[140px]" value={stockFilter} onChange={e => { setStockFilter(e.target.value); setPage(1) }}>
            <option value="all">All Levels</option>
            <option value="low">Low Stock</option>
            <option value="ok">In Stock</option>
            <option value="out">Out of Stock</option>
          </select>
          <span className="text-xs text-txt-faint">{total} item{total !== 1 ? 's' : ''}</span>
        </div>
        <Button variant="primary" onClick={() => setAddOpen(true)}>
          <i className="fas fa-plus text-xs" /> Add Item
        </Button>
      </div>

      {/* Table */}
      <div className="data-card overflow-hidden">
        <div className="overflow-x-auto">
          {loading ? (
            <div className="flex justify-center py-16"><Spinner className="text-2xl text-accent" /></div>
          ) : items.length === 0 ? (
            <EmptyState icon="fa-box-open" message="No items found" />
          ) : (
            <table className="data-table">
              <thead><tr>
                <th scope="col">Name</th>
                <th scope="col">Category</th>
                <th scope="col">Stock</th>
                <th scope="col">Reserved</th>
                <th scope="col">Level</th>
                <th scope="col">Unit</th>
                <th scope="col">Min</th>
                <th scope="col">Ver</th>
                <th scope="col">Actions</th>
              </tr></thead>
              <tbody>
                {items.map(item => {
                  const st  = stockLabel(item)
                  const clr = stockColor(item)
                  const pct = Math.min(100, (item.stock / Math.max(item.minStock * 3, 1)) * 100)
                  return (
                    <tr key={item.id} className={isLow(item) || isOut(item) ? 'low-stock-row' : ''}>
                      <td className="font-medium text-txt">{item.name}</td>
                      <td><span className="text-xs text-txt-muted bg-bg-elevated px-2 py-1 rounded-md">{item.category}</span></td>
                      <td>
                        <div className="flex items-center gap-3">
                          <span className="font-bold text-sm">{item.stock}</span>
                          <div className="stock-bar w-20">
                            <div className="stock-bar-fill" style={{ width: `${pct}%`, background: clr }} />
                          </div>
                        </div>
                      </td>
                      <td>
                        {item.reservedQty > 0
                          ? <span className="badge badge-approved">{item.reservedQty}</span>
                          : <span className="text-txt-faint text-xs">—</span>}
                      </td>
                      <td><span className={`badge ${st.cls}`}>{st.label}</span></td>
                      <td className="text-txt-muted">{item.unit}</td>
                      <td className="text-txt-muted">{item.minStock}</td>
                      <td className="text-txt-faint text-xs font-mono">{item.version}</td>
                      <td>
                        <div className="flex items-center gap-1">
                          <Button size="icon" variant="ghost" aria-label="Restock" onClick={() => setRestockItem(item)}>
                            <i className="fas fa-plus text-success text-xs" />
                          </Button>
                          <Button size="icon" variant="ghost" aria-label="Edit" onClick={() => setEditItem(item)}>
                            <i className="fas fa-pen text-xs" />
                          </Button>
                          <Button size="icon" variant="ghost" aria-label="Delete" onClick={() => setDeleteItem(item)}>
                            <i className="fas fa-trash text-danger text-xs" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination */}
        {pages > 1 && (
          <div className="pagination">
            <span className="pg-info">Page {page} of {pages} — {total} items</span>
            <div className="pg-btns">
              <button className="pg-btn" disabled={page <= 1} onClick={() => load(page - 1)}>
                <i className="fas fa-chevron-left text-[10px]" />
              </button>
              {Array.from({ length: Math.min(pages, 5) }, (_, i) => i + 1).map(p => (
                <button key={p} className={`pg-btn ${p === page ? 'active' : ''}`} onClick={() => load(p)}>{p}</button>
              ))}
              <button className="pg-btn" disabled={page >= pages} onClick={() => load(page + 1)}>
                <i className="fas fa-chevron-right text-[10px]" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Modals */}
      {addOpen && <ItemFormModal cats={cats} onSave={handleAdd} onClose={() => setAddOpen(false)} loading={saving} />}
      {editItem && <ItemFormModal item={editItem} cats={cats} onSave={handleEdit} onClose={() => setEditItem(null)} loading={saving} />}
      {restockItem && <RestockModal item={restockItem} onSave={handleRestock} onClose={() => setRestockItem(null)} loading={saving} />}
      <Confirm
        open={!!deleteItem}
        onClose={() => setDeleteItem(null)}
        onConfirm={handleDelete}
        loading={saving}
        title="Delete item?"
        description={`"${deleteItem?.name}" will be hidden. Transaction history preserved.`}
        confirmLabel="Delete"
        confirmVariant="danger"
      />
    </div>
  )
}
