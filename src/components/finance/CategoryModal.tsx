'use client'

import { useState } from 'react'
import type { FinanceCategory, TxKind } from '@/types/finance'
import { CategoryInput, ICON_GROUPS } from '@/lib/finance'
import Modal, { fieldInput, fieldLabel } from '@/components/savings/Modal'
import ColorPicker, { firstUnusedColor } from '@/components/ui/ColorPicker'
import Button from '@/components/ui/Button'
import MoneyInput from './MoneyInput'
import { ErrorBox, Segmented } from './ui'

interface Props {
  cat?: FinanceCategory
  kind: TxKind
  lockKind?: boolean                   // desde el registro de un movimiento, el tipo ya está decidido
  usedColors: string[]
  onSubmit: (c: CategoryInput) => Promise<string | null>
  onClose: () => void
}

// Crear o editar una categoría propia: nombre, icono, color y presupuesto
export default function CategoryModal({ cat, kind: initialKind, lockKind, usedColors, onSubmit, onClose }: Props) {
  const [kind,   setKind]   = useState<TxKind>(cat?.kind ?? initialKind)
  const [name,   setName]   = useState(cat?.name ?? '')
  const [icon,   setIcon]   = useState(cat?.icon ?? (initialKind === 'income' ? '💼' : '🧾'))
  const [own,    setOwn]    = useState('')
  const [group,  setGroup]  = useState(0)
  const [color,  setColor]  = useState(cat?.color ?? firstUnusedColor(usedColors))
  const [budget, setBudget] = useState<number | null>(cat?.monthly_budget ?? null)
  const [err,    setErr]    = useState('')
  const [saving, setSaving] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) { setErr('Ponle un nombre a la categoría.'); return }
    setSaving(true)
    const r = await onSubmit({ name: name.trim(), kind, icon, color, monthly_budget: kind === 'expense' ? budget : null })
    setSaving(false)
    if (r) setErr(r)
  }

  return (
    <Modal title={cat ? 'Editar categoría' : 'Nueva categoría'} subtitle={kind === 'income' ? 'De ingreso' : 'De gasto'}
      icon={icon} color={color} onClose={onClose} maxWidth={520}>
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        {!lockKind && !cat && (
          <Segmented value={kind} onChange={setKind} color={color} options={[{ id: 'expense', label: 'Gasto' }, { id: 'income', label: 'Ingreso' }]} />
        )}

        <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-end' }}>
          <div style={{
            width: '46px', height: '46px', borderRadius: '12px', flexShrink: 0, fontSize: '24px',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: `${color}1f`, border: `1px solid ${color}66`,
          }}>{icon}</div>
          <div style={{ flex: 1 }}>
            <label style={fieldLabel} htmlFor="cat-name">NOMBRE</label>
            <input id="cat-name" autoFocus value={name} onChange={e => setName(e.target.value)} maxLength={30}
              placeholder={kind === 'income' ? 'Ej.: Clases particulares' : 'Ej.: Gimnasio'} style={fieldInput} />
          </div>
        </div>

        <div>
          <span style={fieldLabel}>ICONO</span>
          <div style={{ display: 'flex', gap: '4px', overflowX: 'auto', scrollbarWidth: 'none', marginBottom: '8px' }}>
            {ICON_GROUPS.map((g, i) => (
              <button key={g.label} type="button" onClick={() => setGroup(i)} style={{
                padding: '4px 9px', borderRadius: '999px', fontSize: '11px', whiteSpace: 'nowrap', cursor: 'pointer',
                background: group === i ? `${color}22` : 'transparent',
                border: `1px solid ${group === i ? `${color}88` : 'var(--border)'}`,
                color: group === i ? color : 'var(--muted)',
              }}>{g.label}</button>
            ))}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(38px, 1fr))', gap: '6px' }}>
            {ICON_GROUPS[group].icons.map(i => (
              <button key={i} type="button" onClick={() => setIcon(i)} aria-pressed={icon === i} aria-label={`Icono ${i}`} style={{
                height: '38px', borderRadius: '9px', fontSize: '19px', cursor: 'pointer',
                background: icon === i ? `${color}22` : '#ffffff04', border: `1px solid ${icon === i ? color : 'var(--border)'}`,
              }}>{i}</button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: '6px', marginTop: '8px', alignItems: 'center' }}>
            <input value={own} onChange={e => setOwn(e.target.value)} maxLength={8} placeholder="O pega tu propio emoji"
              aria-label="Emoji propio" style={{ ...fieldInput, padding: '7px 10px', fontSize: '13px' }} />
            <Button type="button" size="sm" variant="ghost" onClick={() => { const v = own.trim(); if (v) { setIcon([...v].slice(0, 2).join('')); setOwn('') } }}>
              Usar
            </Button>
          </div>
        </div>

        <div>
          <span style={fieldLabel}>COLOR</span>
          <ColorPicker value={color} onChange={setColor} usedColors={usedColors} />
        </div>

        {kind === 'expense' && (
          <div>
            <label style={fieldLabel} htmlFor="cat-budget">PRESUPUESTO MENSUAL EN $ (OPCIONAL)</label>
            <MoneyInput id="cat-budget" value={budget} onChange={setBudget} prefix="$" />
          </div>
        )}

        <ErrorBox msg={err} />
        <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
          <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={saving} style={{ background: color, color: '#0A0E1A' }}>
            {saving ? 'Guardando…' : cat ? 'Guardar' : 'Crear categoría'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
