'use client'

import { useState } from 'react'
import type { BaseCurrency, FinanceCategory, FinanceSettings, RateSource, RatesPayload, TxKind } from '@/types/finance'
import { CategoryInput, FIN_ACCENT, RATE_LABELS, fmtRate, rateValue } from '@/lib/finance'
import { fieldInput, fieldLabel } from '@/components/savings/Modal'
import CategoryModal from './CategoryModal'
import MoneyInput from './MoneyInput'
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
  const [custom, setCustom] = useState<number | null>(settings.custom_rate)
  const [msg,    setMsg]    = useState('')
  const [err,    setErr]    = useState('')
  const [saving, setSaving] = useState(false)
  const [catForm, setCatForm] = useState<{ cat?: FinanceCategory; kind: TxKind } | null>(null)
  const [showArchived, setShowArchived] = useState(false)

  async function save() {
    const value = custom && custom > 0 ? custom : null
    if (src === 'custom' && !value) { setErr('Para usar la tasa personalizada por defecto, escribe su valor.'); return }
    setSaving(true)
    const e = await onSaveSettings({ ...settings, base_currency: base, default_rate_source: src, custom_rate: value, custom_rate_label: label.trim() || 'Personalizada' })
    setSaving(false)
    if (e) { setErr(e); setMsg('') } else { setErr(''); setMsg('Ajustes guardados') ; setTimeout(() => setMsg(''), 2500) }
  }

  const fillFrom = (s: RateSource) => { const v = rateValue(s, rates, settings); if (v) setCustom(Math.round(v * 100) / 100) }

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
            <MoneyInput id="fs-custom" value={custom} onChange={setCustom} prefix="Bs." />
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
          <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
            <Chip active={showArchived} color="var(--muted)" onClick={() => setShowArchived(v => !v)}>Ver archivadas</Chip>
            <Button size="sm" icon={<Plus size={13} />} onClick={() => setCatForm({ kind: 'expense' })} style={{ background: FIN_ACCENT, color: '#0A0E1A' }}>
              Crear categoría
            </Button>
          </div>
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
          cat={catForm.cat} kind={catForm.kind} lockKind={!!catForm.cat}
          usedColors={categories.filter(c => c.kind === catForm.kind && c.id !== catForm.cat?.id).map(c => c.color)}
          onClose={() => setCatForm(null)}
          onSubmit={async v => { const e = await onSaveCategory(v, catForm.cat?.id); if (!e) setCatForm(null); return e }}
        />
      )}
    </div>
  )
}
