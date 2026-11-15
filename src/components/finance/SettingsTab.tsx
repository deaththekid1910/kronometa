'use client'

import { useState } from 'react'
import type { BaseCurrency, FinanceCategory, FinanceSettings, RateSource, RatesPayload, TxKind } from '@/types/finance'
import { CategoryInput, FIN_ACCENT, FIN_ICONS, RATE_LABELS, fmtRate, parseAmount, rateValue } from '@/lib/finance'
import Modal, { fieldInput, fieldLabel } from '@/components/savings/Modal'
import ColorPicker, { firstUnusedColor } from '@/components/ui/ColorPicker'
import Button from '@/components/ui/Button'
import { Plus, Pencil, Archive, ArchiveRestore, Tags } from 'lucide-react'
import { Chip, ErrorBox, IconButton, Segmented, cardStyle } from './ui'

interface Props {
  settings: FinanceSettings
  categories: FinanceCategory[]
  rates: RatesPayload | null
  isMobile: boolean
  onSaveSettings: (s: FinanceSettings) => Promise<string | null>
  onSaveCategory: (c: CategoryInput, id?: string) => Promise<string | null>
  onArchive: (c: FinanceCategory, archived: boolean) => Promise<void>
}

export default function SettingsTab({ settings, categories, rates, isMobile, onSaveSettings, onSaveCategory, onArchive }: Props) {
  const [base,   setBase]   = useState<BaseCurrency>(settings.base_currency)
  const [src,    setSrc]    = useState<RateSource>(settings.default_rate_source)
  const [label,  setLabel]  = useState(settings.custom_rate_label)
  const [custom, setCustom] = useState(settings.custom_rate ? String(settings.custom_rate).replace('.', ',') : '')
  const [msg,    setMsg]    = useState('')
  const [err,    setErr]    = useState('')
  const [saving, setSaving] = useState(false)
  const [catForm, setCatForm] = useState<{ cat?: FinanceCategory; kind: TxKind } | null>(null)
  const [showArchived, setShowArchived] = useState(false)

  async function save() {
    const value = custom.trim() ? parseAmount(custom) : null
    if (value !== null && (!Number.isFinite(value) || value <= 0)) { setErr('La tasa personalizada no es válida.'); return }
    if (src === 'custom' && !value) { setErr('Para usar la tasa personalizada por defecto, escribe su valor.'); return }
    setSaving(true)
    const e = await onSaveSettings({ ...settings, base_currency: base, default_rate_source: src, custom_rate: value, custom_rate_label: label.trim() || 'Personalizada' })
    setSaving(false)
    if (e) { setErr(e); setMsg('') } else { setErr(''); setMsg('Ajustes guardados') ; setTimeout(() => setMsg(''), 2500) }
  }

  const fillFrom = (s: RateSource) => { const v = rateValue(s, rates, settings); if (v) setCustom(v.toFixed(2).replace('.', ',')) }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <section id="fin-settings" style={{ ...cardStyle(isMobile), display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <h3 style={{ margin: 0, fontSize: '12px', letterSpacing: '0.8px', textTransform: 'uppercase' }}>Monedas y tasas</h3>
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '12px' }}>
          <div>
            <span style={fieldLabel}>VER REPORTES EN</span>
            <Segmented value={base} onChange={setBase} color={FIN_ACCENT} options={[{ id: 'USD', label: 'Dólares ($)' }, { id: 'VES', label: 'Bolívares (Bs.)' }]} />
          </div>
          <div>
            <span style={fieldLabel}>TASA POR DEFECTO PARA EL DÓLAR</span>
            <Segmented value={src} onChange={setSrc} color={FIN_ACCENT} options={(['bcv_usd', 'binance', 'custom'] as RateSource[]).map(s => ({
              id: s, label: s === 'custom' ? (label || 'Personal.') : RATE_LABELS[s],
            }))} />
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '12px' }}>
          <div>
            <label style={fieldLabel} htmlFor="fs-label">NOMBRE DE TU TASA PERSONALIZADA</label>
            <input id="fs-label" value={label} onChange={e => setLabel(e.target.value)} maxLength={24} placeholder="Ej.: Tasa del trabajo" style={fieldInput} />
          </div>
          <div>
            <label style={fieldLabel} htmlFor="fs-custom">VALOR (Bs POR 1 $)</label>
            <input id="fs-custom" value={custom} onChange={e => setCustom(e.target.value)} inputMode="decimal" placeholder="Ej.: 980,00" style={{ ...fieldInput, fontFamily: 'var(--font-mono)' }} />
            <div style={{ display: 'flex', gap: '6px', marginTop: '6px', flexWrap: 'wrap' }}>
              <Chip active={false} color={FIN_ACCENT} onClick={() => fillFrom('bcv_usd')}>Copiar BCV ({fmtRate(rates?.bcv_usd)})</Chip>
              <Chip active={false} color={FIN_ACCENT} onClick={() => fillFrom('binance')}>Copiar Binance ({fmtRate(rates?.binance.avg)})</Chip>
            </div>
          </div>
        </div>
        <p style={{ margin: 0, fontSize: '11px', color: 'var(--muted)', lineHeight: 1.5 }}>
          Las tasas BCV y Binance se actualizan solas. La personalizada solo cambia cuando la editas. Cada movimiento guarda la tasa del día en que lo registraste.
        </p>
        <ErrorBox msg={err} />
        <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '10px' }}>
          {msg && <span style={{ fontSize: '12px', color: FIN_ACCENT }}>{msg}</span>}
          <Button onClick={save} disabled={saving} style={{ background: FIN_ACCENT, color: '#0A0E1A' }}>{saving ? 'Guardando…' : 'Guardar ajustes'}</Button>
        </div>
      </section>

      <section style={{ ...cardStyle(isMobile), display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <h3 style={{ margin: 0, fontSize: '12px', letterSpacing: '0.8px', textTransform: 'uppercase', display: 'flex', gap: '8px', alignItems: 'center' }}>
            <Tags size={14} color={FIN_ACCENT} /> Categorías
          </h3>
          <Chip active={showArchived} color="var(--muted)" onClick={() => setShowArchived(v => !v)}>Ver archivadas</Chip>
        </div>
        {(['expense', 'income'] as TxKind[]).map(kind => (
          <div key={kind}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <span style={fieldLabel}>{kind === 'expense' ? 'DE GASTO' : 'DE INGRESO'}</span>
              <Button size="sm" variant="ghost" icon={<Plus size={12} />} onClick={() => setCatForm({ kind })}>Nueva</Button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, minmax(0, 1fr))', gap: '6px' }}>
              {categories.filter(c => c.kind === kind && (showArchived || !c.archived)).map(c => (
                <div key={c.id} style={{
                  display: 'flex', alignItems: 'center', gap: '10px', padding: '8px 10px', opacity: c.archived ? 0.5 : 1,
                  borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)', background: '#ffffff04',
                }}>
                  <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: c.color, flexShrink: 0 }} />
                  <span style={{ fontSize: '15px' }}>{c.icon}</span>
                  <span style={{ flex: 1, fontSize: '13px', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.name}</span>
                  <IconButton title="Editar" onClick={() => setCatForm({ cat: c, kind })}><Pencil size={12} /></IconButton>
                  <IconButton title={c.archived ? 'Restaurar' : 'Archivar'} onClick={() => onArchive(c, !c.archived)}>
                    {c.archived ? <ArchiveRestore size={12} /> : <Archive size={12} />}
                  </IconButton>
                </div>
              ))}
            </div>
          </div>
        ))}
        <p style={{ margin: 0, fontSize: '11px', color: 'var(--muted)' }}>Archivar oculta la categoría al registrar, pero conserva su historial en los reportes.</p>
      </section>

      {catForm && (
        <CategoryModal
          cat={catForm.cat} kind={catForm.kind}
          usedColors={categories.filter(c => c.kind === catForm.kind && c.id !== catForm.cat?.id).map(c => c.color)}
          onClose={() => setCatForm(null)}
          onSubmit={async v => { const e = await onSaveCategory(v, catForm.cat?.id); if (!e) setCatForm(null); return e }}
        />
      )}
    </div>
  )
}

function CategoryModal({ cat, kind, usedColors, onSubmit, onClose }: {
  cat?: FinanceCategory; kind: TxKind; usedColors: string[]
  onSubmit: (c: CategoryInput) => Promise<string | null>; onClose: () => void
}) {
  const [name,   setName]   = useState(cat?.name ?? '')
  const [icon,   setIcon]   = useState(cat?.icon ?? (kind === 'income' ? '💼' : '🧾'))
  const [color,  setColor]  = useState(cat?.color ?? firstUnusedColor(usedColors))
  const [budget, setBudget] = useState(cat?.monthly_budget ? String(cat.monthly_budget) : '')
  const [err,    setErr]    = useState('')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) { setErr('Ponle un nombre.'); return }
    const b = budget.trim() ? parseAmount(budget) : null
    if (b !== null && (!Number.isFinite(b) || b <= 0)) { setErr('El presupuesto no es válido.'); return }
    const r = await onSubmit({ name: name.trim(), kind, icon, color, monthly_budget: kind === 'expense' ? b : null })
    if (r) setErr(r)
  }

  return (
    <Modal title={cat ? 'Editar categoría' : kind === 'income' ? 'Nueva categoría de ingreso' : 'Nueva categoría de gasto'} icon={icon} color={color} onClose={onClose} maxWidth={500}>
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div>
          <label style={fieldLabel} htmlFor="cat-name">NOMBRE</label>
          <input id="cat-name" autoFocus value={name} onChange={e => setName(e.target.value)} maxLength={30} style={fieldInput} />
        </div>
        <div>
          <span style={fieldLabel}>ICONO</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {FIN_ICONS.map(i => (
              <button key={i} type="button" onClick={() => setIcon(i)} aria-pressed={icon === i} style={{
                width: '34px', height: '34px', borderRadius: '8px', fontSize: '17px', cursor: 'pointer',
                background: icon === i ? `${color}22` : 'transparent', border: `1px solid ${icon === i ? color : 'var(--border)'}`,
              }}>{i}</button>
            ))}
          </div>
        </div>
        <div>
          <span style={fieldLabel}>COLOR</span>
          <ColorPicker value={color} onChange={setColor} usedColors={usedColors} />
        </div>
        {kind === 'expense' && (
          <div>
            <label style={fieldLabel} htmlFor="cat-budget">PRESUPUESTO MENSUAL EN $ (OPCIONAL)</label>
            <input id="cat-budget" value={budget} onChange={e => setBudget(e.target.value)} inputMode="decimal" placeholder="Ej.: 150" style={fieldInput} />
          </div>
        )}
        <ErrorBox msg={err} />
        <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
          <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button type="submit" style={{ background: color, color: '#0A0E1A' }}>{cat ? 'Guardar' : 'Crear'}</Button>
        </div>
      </form>
    </Modal>
  )
}
