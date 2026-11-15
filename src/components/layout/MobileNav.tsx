'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import { useXPStore } from '@/store/xpStore'
import { getUserXP } from '@/lib/gamification'
import NotificationBell from '@/components/notifications/NotificationBell'
import { LayoutDashboard, Vault, Landmark, Target, Repeat2, BarChart2, Trophy, Globe, BookOpen, Settings, LogOut, X, Menu, ListChecks, CalendarClock } from 'lucide-react'

const navLinks = [
  { href: '/dashboard',    icon: LayoutDashboard, label: 'Dashboard' },
  { href: '/daily',        icon: ListChecks,      label: 'Diarias' },
  { href: '/schedule',     icon: CalendarClock,   label: 'Horario' },
  { href: '/goals',        icon: Target,          label: 'Metas' },
  { href: '/habits',       icon: Repeat2,         label: 'Hábitos' },
  { href: '/finance',      icon: Landmark,        label: 'Finanzas' },
  { href: '/savings',      icon: Vault,           label: 'Almacén' },
  { href: '/world',        icon: Globe,           label: 'Mundo' },
  { href: '/reports',      icon: BarChart2,       label: 'Reportes' },
  { href: '/achievements', icon: Trophy,          label: 'Logros' },
  { href: '/diary',        icon: BookOpen,        label: 'Diario' },
]

interface Project { id: string; title: string; color: string }
interface UserProfile { name: string; initials: string }

export default function MobileNav() {
  const [open,     setOpen]     = useState(false)
  const [projects, setProjects] = useState<Project[]>([])
  const [profile,  setProfile]  = useState<UserProfile>({ name: '', initials: '' })
  const pathname                = usePathname()
  const router                  = useRouter()
  const { levelInfo, setXP }    = useXPStore()

  useEffect(() => { loadData() }, [])

  async function loadData() {
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    const name     = user.user_metadata?.full_name || user.email?.split('@')[0] || 'Usuario'
    const parts    = name.trim().split(' ')
    const initials = parts.length >= 2
      ? parts[0][0].toUpperCase() + parts[1][0].toUpperCase()
      : name.slice(0, 2).toUpperCase()

    setProfile({ name, initials })

    const { data: goals } = await supabase
      .from('goals')
      .select('id, title, color')
      .eq('user_id', user.id)
      .eq('type', 'goal')
      .eq('archived', false)
      .order('created_at', { ascending: false })
      .limit(4)

    if (goals) setProjects(goals.map(g => ({ id: g.id, title: g.title, color: g.color })))

    const xp = await getUserXP(user.id)
    setXP(xp)
  }

  async function handleLogout() {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  return (
    <>
      {/* TOPBAR MÓVIL */}
      <div style={{
        position: 'fixed', top: 0, left: 0, right: 0, zIndex: 40,
        height: '52px', background: 'var(--surface2)',
        borderBottom: '1px solid var(--border)',
        display: 'flex', alignItems: 'center',
        justifyContent: 'space-between', padding: '0 16px',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <img src="/brand/emblem.png" alt="" width={28} height={28} style={{ width: '28px', height: '28px', borderRadius: '50%', flexShrink: 0, boxShadow: '0 0 12px #00F5FF55' }} />
          <span style={{ fontSize: '15px', fontWeight: 600 }}>
            Krono<span style={{ color: 'var(--cyan)' }}>Meta</span>
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <div style={{
              width: '22px', height: '22px', borderRadius: '6px',
              background: 'linear-gradient(135deg,var(--purple),var(--cyan))',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '10px', fontWeight: 700, color: '#0A0E1A',
            }}>{levelInfo.level}</div>
            <span style={{ fontSize: '11px', color: 'var(--cyan)', fontFamily: 'var(--font-mono)' }}>
              {levelInfo.xp} XP
            </span>
          </div>

          {/* CAMPANA DE NOTIFICACIONES */}
          <NotificationBell />

          <button onClick={() => setOpen(true)} style={{
            background: 'none', border: 'none', color: 'var(--text)',
            cursor: 'pointer', padding: '4px', display: 'flex',
          }}>
            <Menu size={22} />
          </button>
        </div>
      </div>

      {/* OVERLAY */}
      {open && (
        <div onClick={() => setOpen(false)} style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)',
          backdropFilter: 'blur(4px)', zIndex: 48,
        }} />
      )}

      {/* DRAWER */}
      <div style={{
        position: 'fixed', top: 0, left: 0, bottom: 0, zIndex: 49,
        width: '260px', background: 'var(--surface2)',
        borderRight: '1px solid var(--border)',
        transform: open ? 'translateX(0)' : 'translateX(-100%)',
        transition: 'transform 0.25s ease',
        display: 'flex', flexDirection: 'column',
        padding: '16px 12px', overflowY: 'auto',
      }}>
        <div style={{
          display: 'flex', justifyContent: 'space-between',
          alignItems: 'center', marginBottom: '20px', padding: '0 8px',
        }}>
          <span style={{ fontSize: '15px', fontWeight: 600 }}>
            Krono<span style={{ color: 'var(--cyan)' }}>Meta</span>
          </span>
          <button onClick={() => setOpen(false)} style={{
            background: 'none', border: 'none',
            color: 'var(--muted)', cursor: 'pointer', display: 'flex',
          }}>
            <X size={20} />
          </button>
        </div>

        {/* PERFIL */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: '10px',
          padding: '12px', borderRadius: 'var(--radius-md)',
          background: '#ffffff05', border: '1px solid var(--border)',
          marginBottom: '20px',
        }}>
          <div style={{
            width: '36px', height: '36px', borderRadius: '9px', flexShrink: 0,
            background: 'linear-gradient(135deg,var(--cyan),var(--purple))',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '13px', fontWeight: 700, color: '#0A0E1A',
          }}>{profile.initials || '..'}</div>
          <div style={{ minWidth: 0 }}>
            <div style={{
              fontSize: '13px', fontWeight: 500,
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
            }}>
              {profile.name || '...'}
            </div>
            <div style={{ fontSize: '11px', color: 'var(--cyan)', fontFamily: 'var(--font-mono)' }}>
              Nv.{levelInfo.level} · {levelInfo.xp} XP
            </div>
          </div>
        </div>

        {/* NAV */}
        <div style={{
          fontSize: '10px', color: 'var(--dim)',
          letterSpacing: '1.5px', padding: '0 8px', marginBottom: '6px',
        }}>
          NAVEGACIÓN
        </div>
        <nav style={{ display: 'flex', flexDirection: 'column', gap: '2px', marginBottom: '20px' }}>
          {navLinks.map(({ href, icon: Icon, label }) => {
            const active = pathname === href
            return (
              <Link key={href} href={href} onClick={() => setOpen(false)} style={{
                display: 'flex', alignItems: 'center', gap: '10px',
                padding: '11px 12px', borderRadius: 'var(--radius-sm)',
                color: active ? 'var(--cyan)' : 'var(--muted)',
                background: active ? '#00F5FF0D' : 'transparent',
                border: `1px solid ${active ? '#00F5FF22' : 'transparent'}`,
                fontSize: '14px', fontWeight: active ? 500 : 400,
                transition: 'all var(--transition)',
              }}>
                <Icon size={18} />
                {label}
              </Link>
            )
          })}
        </nav>

        {/* PROYECTOS */}
        {projects.length > 0 && (
          <>
            <div style={{
              fontSize: '10px', color: 'var(--dim)',
              letterSpacing: '1.5px', padding: '0 8px', marginBottom: '6px',
            }}>
              PROYECTOS
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', marginBottom: '20px' }}>
              {projects.map(p => (
                <Link key={p.id} href={`/goals/${p.id}`} onClick={() => setOpen(false)} style={{
                  display: 'flex', alignItems: 'center', gap: '10px',
                  padding: '9px 12px', borderRadius: 'var(--radius-sm)',
                  color: 'var(--muted)', fontSize: '13px',
                  transition: 'all var(--transition)', textDecoration: 'none',
                }}>
                  <span style={{
                    width: '7px', height: '7px', borderRadius: '50%',
                    background: p.color, flexShrink: 0,
                    boxShadow: `0 0 6px ${p.color}88`,
                  }} />
                  <span style={{
                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                  }}>{p.title}</span>
                </Link>
              ))}
            </div>
          </>
        )}

        <div style={{ flex: 1 }} />

        {/* XP BAR */}
        <div style={{
          background: 'var(--surface)', border: '1px solid #B026FF33',
          borderRadius: 'var(--radius-md)', padding: '12px', marginBottom: '10px',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
            <span style={{ fontSize: '12px', fontWeight: 500 }}>{levelInfo.title}</span>
            <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', color: 'var(--muted)' }}>
              Nv.{levelInfo.level}
            </span>
          </div>
          <div style={{ height: '4px', background: 'var(--border)', borderRadius: '4px', overflow: 'hidden' }}>
            <div style={{
              height: '100%', width: `${levelInfo.progress}%`,
              background: 'linear-gradient(90deg,var(--purple),var(--cyan))',
              borderRadius: '4px',
            }} />
          </div>
          <div style={{
            fontSize: '10px', color: 'var(--muted)',
            marginTop: '4px', textAlign: 'right',
            fontFamily: 'var(--font-mono)',
          }}>
            {levelInfo.xpInLevel}/{levelInfo.xpForNext} XP
          </div>
        </div>

        {/* AJUSTES */}
        <Link href="/settings" onClick={() => setOpen(false)} style={{
          display: 'flex', alignItems: 'center', gap: '10px',
          padding: '10px 12px', borderRadius: 'var(--radius-sm)',
          color: 'var(--muted)', fontSize: '13px', marginBottom: '6px',
          transition: 'all var(--transition)', textDecoration: 'none',
        }}>
          <Settings size={16} />
          Ajustes
        </Link>

        {/* LOGOUT */}
        <button onClick={handleLogout} style={{
          display: 'flex', alignItems: 'center', gap: '10px',
          padding: '10px 12px', borderRadius: 'var(--radius-sm)',
          background: 'none', border: '1px solid var(--border)',
          color: 'var(--muted)', fontSize: '13px', cursor: 'pointer',
          width: '100%', transition: 'all var(--transition)',
        }}>
          <LogOut size={16} />
          Cerrar sesión
        </button>
      </div>
    </>
  )
}