'use client'

import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

export interface FinanceTabDef<T extends string> { id: T; label: string; icon: React.ReactNode; count?: number }

// Fila de pestañas de Finanzas con desplazamiento horizontal: en PC se mueve con
// la rueda del ratón o con las flechas, en el móvil deslizando. La pestaña activa
// siempre queda a la vista.
export default function FinanceTabs<T extends string>({ tabs, active, onChange, color, isMobile }: {
  tabs: FinanceTabDef<T>[]; active: T; onChange: (id: T) => void; color: string; isMobile: boolean
}) {
  const ref = useRef<HTMLElement>(null)
  const [edges, setEdges] = useState({ left: false, right: false })

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => setEdges({
      left: el.scrollLeft > 2,
      right: el.scrollLeft + el.clientWidth < el.scrollWidth - 2,
    })
    // La rueda vertical del ratón desplaza la fila hacia los lados
    const onWheel = (e: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return
      e.preventDefault()
      el.scrollLeft += e.deltaY
    }
    update()
    el.addEventListener('scroll', update, { passive: true })
    el.addEventListener('wheel', onWheel, { passive: false })
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => {
      el.removeEventListener('scroll', update)
      el.removeEventListener('wheel', onWheel)
      ro.disconnect()
    }
  }, [])

  useEffect(() => {
    const btn = ref.current?.querySelector<HTMLElement>('[aria-selected="true"]')
    btn?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' })
  }, [active])

  const scrollBy = (dir: 1 | -1) => ref.current?.scrollBy({ left: dir * 220, behavior: 'smooth' })

  const arrow = (dir: 1 | -1) => (
    <button type="button" aria-label={dir < 0 ? 'Ver pestañas anteriores' : 'Ver más pestañas'} onClick={() => scrollBy(dir)} style={{
      position: 'absolute', top: '1px', bottom: '1px', [dir < 0 ? 'left' : 'right']: '1px', width: '34px', zIndex: 1,
      display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', border: 'none',
      borderRadius: dir < 0 ? 'var(--radius-md) 0 0 var(--radius-md)' : '0 var(--radius-md) var(--radius-md) 0',
      color: color,
      background: dir < 0
        ? 'linear-gradient(90deg, var(--surface) 55%, transparent)'
        : 'linear-gradient(270deg, var(--surface) 55%, transparent)',
    }}>
      {dir < 0 ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}
    </button>
  )

  return (
    <div style={{ position: 'relative', minWidth: 0 }}>
      {edges.left && arrow(-1)}
      <nav ref={ref} role="tablist" className="fin-tabs" style={{
        display: 'flex', gap: '6px', overflowX: 'auto', overflowY: 'hidden', padding: '4px',
        background: 'var(--surface)', border: '1px solid var(--border)',
        borderRadius: 'var(--radius-md)', scrollbarWidth: 'thin', scrollbarColor: `${color}55 transparent`,
        WebkitOverflowScrolling: 'touch', scrollPaddingInline: '36px',
      }}>
        {tabs.map(t => {
          const on = t.id === active
          return (
            <button key={t.id} role="tab" aria-selected={on} onClick={() => onChange(t.id)} style={{
              flex: '1 0 auto',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '7px',
              padding: isMobile ? '8px 12px' : '9px 14px',
              borderRadius: 'var(--radius-sm)', cursor: 'pointer', whiteSpace: 'nowrap',
              fontSize: '13px', fontWeight: on ? 600 : 500,
              color: on ? color : 'var(--muted)',
              background: on ? '#ffffff0a' : 'transparent',
              border: `1px solid ${on ? 'var(--border)' : 'transparent'}`,
              boxShadow: on ? `inset 0 -2px 0 ${color}` : 'none',
              transition: 'all var(--transition)',
            }}>
              {t.icon}{t.label}
              {!!t.count && (
                <span style={{
                  minWidth: '20px', padding: '1px 6px', borderRadius: '10px', boxSizing: 'border-box',
                  fontSize: '11px', fontFamily: 'var(--font-mono)', textAlign: 'center',
                  background: on ? `${color}22` : '#ffffff0d', color: on ? color : 'var(--muted)',
                }}>{t.count}</span>
              )}
            </button>
          )
        })}
      </nav>
      {edges.right && arrow(1)}
    </div>
  )
}
