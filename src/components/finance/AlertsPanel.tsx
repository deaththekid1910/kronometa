'use client'

import type { FinanceAlert } from '@/types/finance'
import { AlertOctagon, AlertTriangle, Info, PartyPopper } from 'lucide-react'

const STYLE = {
  danger:  { color: '#FF3860', icon: <AlertOctagon size={15} /> },
  warning: { color: '#FFB800', icon: <AlertTriangle size={15} /> },
  success: { color: '#00FF88', icon: <PartyPopper size={15} /> },
  info:    { color: '#00F5FF', icon: <Info size={15} /> },
}

export default function AlertsPanel({ alerts }: { alerts: FinanceAlert[] }) {
  if (!alerts.length) {
    return <p style={{ fontSize: '12px', color: 'var(--muted)', margin: 0 }}>Registra movimientos para ver aquí tus alertas y consejos.</p>
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      {alerts.map(a => {
        const s = STYLE[a.level]
        return (
          <div key={a.id} role={a.level === 'danger' ? 'alert' : undefined} style={{
            display: 'flex', gap: '10px', padding: '10px 12px', borderRadius: 'var(--radius-md)',
            background: `${s.color}0d`, border: `1px solid ${s.color}33`,
          }}>
            <span style={{ color: s.color, display: 'flex', paddingTop: '1px', flexShrink: 0 }}>{s.icon}</span>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '13px', fontWeight: 600, color: s.color }}>{a.title}</div>
              <div style={{ fontSize: '12px', color: 'var(--muted)', marginTop: '2px', lineHeight: 1.45 }}>{a.detail}</div>
            </div>
          </div>
        )
      })}
    </div>
  )
}
