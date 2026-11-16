// Registra este dispositivo para recibir push del servidor (avisos con la app
// cerrada). Es idempotente: se llama en cada carga para refrescar la
// suscripción y la zona horaria.

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4)
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'))
  const out = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

export type PushSetupResult = 'ok' | 'unsupported' | 'no-permission' | 'no-key' | 'error'

export async function ensurePushSubscription(): Promise<PushSetupResult> {
  if (typeof window === 'undefined') return 'unsupported'
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    return 'unsupported'
  }
  if (Notification.permission !== 'granted') return 'no-permission'

  const vapid = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
  if (!vapid) return 'no-key'

  try {
    const reg = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<null>(resolve => setTimeout(() => resolve(null), 5000)),
    ])
    if (!reg) return 'error'

    const appKey = urlBase64ToUint8Array(vapid)
    let sub = await reg.pushManager.getSubscription()

    // Si la suscripción existente se creó con otra clave VAPID, se rehace.
    if (sub) {
      const current = sub.options.applicationServerKey
      const same = current && new Uint8Array(current).every((b, i) => b === appKey[i])
      if (!same) {
        await sub.unsubscribe()
        sub = null
      }
    }
    if (!sub) {
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: appKey })
    }

    const res = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subscription: sub.toJSON(),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      }),
    })
    return res.ok ? 'ok' : 'error'
  } catch (e) {
    console.warn('No se pudo activar push:', e)
    return 'error'
  }
}
