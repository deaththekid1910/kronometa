'use client'

import { useMemo, useState } from 'react'
import type { FinanceCategory, FinanceTransaction, TxKind } from '@/types/finance'
import { CategoryInput, EXPENSE_COLOR, INCOME_COLOR, fmtCurrency } from '@/lib/finance'
import Button from '@/components/ui/Button'
import { Plus, Pencil, Archive, ArchiveRestore, Trash2 } from 'lucide-react'
import CategoryModal from './CategoryModal'
import { Chip, IconButton, cardStyle } from './ui'

interface Props {
  categories: FinanceCategory[]
  txs: FinanceTransaction[]
  isMobile: boolean
  onSaveCategory: (c: CategoryInput, id?: string) => Promise<string | null>
  onArchive: (c: FinanceCategory, archived: boolean) => Promise<void>
  onDelete: (c: FinanceCategory) => Promise<void>
}

// Gestión de categorías de ingresos y gastos, con su icono, color y presupuesto
export default function CategoriesTab({ categories, txs, isMobile, onSaveCategory, onArchive, onDelete }: Props) {
  const [form, setForm] = useState<{ cat?: FinanceCategory; kind: TxKind } | null>(null)
  const [showArchived, setShowArchived] = useState(false)
  const [confirm, setConfirm] = useState<string | null>(null)

  const used = useMemo(() => {
    const m = new Map<string, number>()
    for (const t of txs) if (t.category_id) m.set(t.category_id, (m.get(t.category_id) ?? 0) + 1)
    return m
  }, [txs])

  const columns: { kind: TxKind; title: string; color: string }[] = [
    { kind: 'income', title: 'Ingresos', color: INCOME_COLOR },
    { kind: 'expense', title: 'Gastos', color: EXPENSE_COLOR },
  ]
  const archivedCount = categories.filter(c => c.archived).length

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
        <p style={{ margin: 0, fontSize: '12px', color: 'var(--muted)', lineHeight: 1.5, flex: '1 1 240px' }}>
          Organiza tus movimientos con categorías propias. Archivar oculta la categoría al registrar, pero conserva su historial.
        </p>
        {archivedCount > 0 && (
          <Chip active={showArchived} color="var(--muted)" onClick={() => setShowArchived(v => !v)}>Ver archivadas ({archivedCount})</Chip>
        )}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))', gap: '12px', alignItems: 'start' }}>
        {columns.map(col => {
          const list = categories.filter(c => c.kind === col.kind && (showArchived || !c.archived))
          return (
            <section key={col.kind} style={{ ...cardStyle(isMobile), borderColor: `${col.color}44`, display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                <h3 style={{ margin: 0, fontSize: '13px', letterSpacing: '0.8px', textTransform: 'uppercase', color: col.color }}>
                  {col.title} <span style={{ color: 'var(--muted)', fontWeight: 400 }}>· {list.length}</span>
                </h3>
                <Button size="sm" icon={<Plus size={13} />} onClick={() => setForm({ kind: col.kind })} style={{ background: col.color, color: '#0A0E1A' }}>
                  Nueva
                </Button>
              </div>
              {list.length === 0 && <p style={{ margin: 0, fontSize: '12px', color: 'var(--muted)' }}>Aún no hay categorías de {col.title.toLowerCase()}.</p>}
              {list.map(c => {
                const n = used.get(c.id) ?? 0
                return (
                  <div key={c.id} style={{
                    display: 'flex', alignItems: 'center', gap: '10px', padding: '8px 10px', opacity: c.archived ? 0.55 : 1,
                    borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)', background: '#ffffff04',
                  }}>
                    <div style={{
                      width: '34px', height: '34px', borderRadius: '9px', flexShrink: 0, fontSize: '17px',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      background: `${c.color}1f`, border: `1px solid ${c.color}66`,
                    }}>{c.icon}</div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: '13px', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {c.name}{c.archived && <span style={{ fontSize: '11px', color: 'var(--muted)' }}> · archivada</span>}
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--muted)' }}>
                        {n} movimiento{n === 1 ? '' : 's'}
                        {c.kind === 'expense' && c.monthly_budget ? ` · presupuesto ${fmtCurrency(c.monthly_budget, 'USD')}/mes` : ''}
                      </div>
                    </div>
                    {confirm === c.id ? (
                      <>
                        <button type="button" onClick={() => { setConfirm(null); onDelete(c) }} style={smallBtn(EXPENSE_COLOR)}>Borrar</button>
                        <button type="button" onClick={() => setConfirm(null)} style={smallBtn('var(--muted)')}>No</button>
                      </>
                    ) : (
                      <>
                        <IconButton title="Editar" onClick={() => setForm({ cat: c, kind: c.kind })}><Pencil size={12} /></IconButton>
                        <IconButton title={c.archived ? 'Restaurar' : 'Archivar'} onClick={() => onArchive(c, !c.archived)}>
                          {c.archived ? <ArchiveRestore size={12} /> : <Archive size={12} />}
                        </IconButton>
                        {n === 0 && <IconButton title="Borrar (no tiene movimientos)" color={EXPENSE_COLOR} onClick={() => setConfirm(c.id)}><Trash2 size={12} /></IconButton>}
                      </>
                    )}
                  </div>
                )
              })}
            </section>
          )
        })}
      </div>
      <p style={{ margin: 0, fontSize: '11px', color: 'var(--muted)' }}>
        Solo se pueden borrar las categorías sin movimientos; las demás se archivan para no perder su historial.
      </p>

      {form && (
        <CategoryModal
          cat={form.cat} kind={form.kind} lockKind
          usedColors={categories.filter(c => c.kind === form.kind && c.id !== form.cat?.id).map(c => c.color)}
          onClose={() => setForm(null)}
          onSubmit={async v => { const e = await onSaveCategory(v, form.cat?.id); if (!e) setForm(null); return e }}
        />
      )}
    </div>
  )
}

const smallBtn = (color: string): React.CSSProperties => ({
  padding: '5px 9px', borderRadius: '7px', fontSize: '11px', cursor: 'pointer',
  background: 'transparent', border: `1px solid ${color}`, color,
})
