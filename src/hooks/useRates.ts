'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { RatesPayload } from '@/types/finance'

const REFRESH_MS = 10 * 60 * 1000        // cada 10 minutos
const STORE_KEY  = 'kronometa.finance.rates'

// Tasas BCV / Binance que se actualizan solas: al abrir, cada 10 min y al
// volver a la pestaña. Guarda la última respuesta para mostrarla al instante.
export function useRates(onFresh?: (r: RatesPayload) => void) {
  const [rates,   setRates]   = useState<RatesPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [error,   setError]   = useState('')
  const onFreshRef = useRef(onFresh)
  useEffect(() => { onFreshRef.current = onFresh }, [onFresh])

  const fetchRates = useCallback(async (force = false) => {
    setLoading(true)
    try {
      const res = await fetch(`/api/rates${force ? '?force=1' : ''}`, { cache: 'no-store' })
      if (!res.ok) throw new Error()
      const data = (await res.json()) as RatesPayload
      setRates(data)
      setError('')
      try { localStorage.setItem(STORE_KEY, JSON.stringify(data)) } catch {}
      onFreshRef.current?.(data)
    } catch {
      setError('No se pudieron actualizar las tasas. Se muestran las últimas conocidas.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORE_KEY)
      // eslint-disable-next-line react-hooks/set-state-in-effect -- valor guardado mientras llega el real
      if (saved) setRates(JSON.parse(saved))
    } catch {}
    fetchRates()
    const id = setInterval(() => fetchRates(), REFRESH_MS)
    const onVisible = () => { if (document.visibilityState === 'visible') fetchRates() }
    document.addEventListener('visibilitychange', onVisible)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', onVisible) }
  }, [fetchRates])

  return { rates, loading, error, refresh: () => fetchRates(true) }
}
