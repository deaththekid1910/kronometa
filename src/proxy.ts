import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  // /api/push/dispatch lo llama pg_cron sin cookies; se protege con CRON_SECRET
  // /api/schedule/answer lo llama el service worker desde los botones Sí/No de
  // la notificación (con la app cerrada); se protege con una firma propia.
  if (pathname === '/api/push/dispatch' || pathname === '/api/schedule/answer') {
    return NextResponse.next({ request })
  }

  // RUTAS PÚBLICAS — no requieren autenticación. Igual se consulta la sesión:
  // la app instalada abre en "/", y con sesión activa debe ir directo al panel
  // en vez de mostrar la portada con "Iniciar sesión".
  const publicRoutes = ['/', '/login', '/register']

  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          )
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const { data: { user } } = await supabase.auth.getUser()

  // Redirige conservando las cookies de sesión renovadas por getUser(); si se
  // pierden, el token refrescado no llega al navegador y la sesión se cae.
  const redirectTo = (path: string) => {
    const res = NextResponse.redirect(new URL(path, request.url))
    supabaseResponse.cookies.getAll().forEach(c => res.cookies.set(c))
    return res
  }

  // Si está autenticado e intenta ir a la portada, login o register → dashboard
  if (user && publicRoutes.includes(pathname)) {
    return redirectTo('/dashboard')
  }

  if (!user && publicRoutes.includes(pathname)) {
    return supabaseResponse
  }

  // Si NO está autenticado e intenta acceder a rutas protegidas → login
  if (!user) {
    return redirectTo('/login')
  }

  return supabaseResponse
}

export const config = {
  matcher: [
    // manifest.json y sw.js deben ser públicos: el navegador pide el manifest
    // sin cookies al instalar la app, y si redirige a /login no toma los iconos.
    '/((?!_next/static|_next/image|favicon.ico|manifest.json|sw.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
}
