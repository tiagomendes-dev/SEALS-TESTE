'use client'

import Link from 'next/link'
import { Bird, CalendarDays, ChartPie, KeyRound, LogOut, RefreshCw, UsersRound } from 'lucide-react'
import { logout } from '@/lib/api'
import type { Sync } from '@/lib/use-agenda'
import type { Role, SessionUser } from '@/lib/types'
import { ROLE_LABEL, canManageTeam, canUseAgenda } from '@/lib/permissions'
import { NotificationCenter } from './notification-center'

type Props = {
  current: 'agenda' | 'dashboard' | 'equipe'
  user: SessionUser
  sync?: Sync
  syncedAt?: Date | null
  onRefresh?: () => void
}

const links = [
  { id: 'agenda', href: '/', label: 'Agenda', Icon: CalendarDays, allow: canUseAgenda },
  { id: 'dashboard', href: '/dashboard', label: 'Dashboard', Icon: ChartPie, allow: (_: Role) => true },
  { id: 'equipe', href: '/equipe', label: 'Equipe', Icon: UsersRound, allow: canManageTeam },
] as const

export function SiteHeader({ current, user, sync, syncedAt, onRefresh }: Props) {
  const visibleLinks = links.filter((l) => l.allow(user.role))

  async function signOut() {
    await logout().catch(() => {})
    window.location.href = '/login'
  }

  const syncLabel =
    sync === 'syncing' ? 'Sincronizando…' : sync === 'offline' ? 'Sem conexão com a planilha' : sync === 'loading' ? 'Conectando…' : `Sincronizado às ${syncedAt?.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
  const syncStyle =
    sync === 'offline' ? 'bg-[#fdf3f0] text-[#b4553a]' : sync === 'ok' ? 'bg-[#eff6f2] text-[#438268]' : 'bg-[#f3f5f7] text-[#7c8692]'
  const dotStyle = sync === 'offline' ? 'bg-[#db856a]' : sync === 'ok' ? 'bg-[#4f9d7d]' : 'bg-[#a3aab3] animate-pulse'

  return (
    <header className="sticky top-0 z-10 flex h-[64px] items-center justify-between gap-3 border-b border-[#e5e3dc] bg-[#fcfcfa] px-4 md:px-8">
      <div className="flex min-w-0 items-center gap-3 sm:gap-6">
        <Link href="/" className="flex items-center gap-3" aria-label="Equipe SEALS, início">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#173b55] text-white shadow-[0_2px_8px_rgba(23,59,85,0.12)]"><Bird size={18} strokeWidth={2.2} /></span>
          <span className="hidden text-[16px] font-bold tracking-[-0.35px] text-[#1d2b3a] min-[420px]:inline">Equipe SEALS</span>
        </Link>
        <nav aria-label="Páginas" className="hidden items-center gap-1 md:flex">
          {visibleLinks.map(({ id, href, label, Icon }) => (
            <Link
              key={id}
              href={href}
              aria-current={current === id ? 'page' : undefined}
              className={`flex h-9 items-center gap-2 rounded-lg px-3 text-[12px] font-semibold transition ${current === id ? 'bg-[#eef3f6] text-[#173b55]' : 'text-[#7c8692] hover:bg-[#f6f7f8] hover:text-[#25384b]'}`}
            >
              <Icon size={15} /> {label}
            </Link>
          ))}
        </nav>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        {sync && (
          <div aria-live="polite" className={`hidden items-center gap-2 rounded-full px-3 py-1.5 text-[11px] font-medium lg:flex ${syncStyle}`}><span className={`size-1.5 rounded-full ${dotStyle}`} /> {syncLabel}</div>
        )}
        {onRefresh && (
          <button onClick={onRefresh} aria-label="Atualizar agenda" title="Atualizar agora" className="rounded-xl border border-[#eceef1] p-2.5 text-[#75808c] hover:bg-[#f7f8f9]"><RefreshCw size={17} className={sync === 'syncing' ? 'animate-spin' : ''} /></button>
        )}
        <NotificationCenter user={user} />
        <div className="flex items-center gap-2.5 border-l border-[#e5e3dc] pl-3">
          <div className="hidden min-w-0 text-right sm:block">
            <p className="max-w-[140px] truncate text-[12px] font-semibold leading-tight text-[#1d2b3a]">{user.nome}</p>
            <p className="text-[10px] leading-tight text-[#8a959f]">{ROLE_LABEL[user.role]}</p>
          </div>
          {user.role !== 'admin' && <Link href="/trocar-senha" aria-label="Alterar senha" title="Alterar senha" className="rounded-xl border border-[#eceef1] p-2.5 text-[#75808c] hover:bg-[#f7f8f9]"><KeyRound size={17} /></Link>}
          <button onClick={signOut} aria-label="Sair" title="Sair" className="rounded-xl border border-[#eceef1] p-2.5 text-[#75808c] hover:bg-[#fdf3f0] hover:text-[#b4553a]"><LogOut size={17} /></button>
        </div>
      </div>
      <nav aria-label="Navegação principal" className={`fixed inset-x-0 bottom-0 z-30 grid ${visibleLinks.length === 2 ? 'grid-cols-2' : 'grid-cols-3'} border-t border-[#e5e3dc] bg-[#fcfcfa]/95 px-2 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgba(23,43,59,0.06)] backdrop-blur md:hidden`}>
        {visibleLinks.map(({ id, href, label, Icon }) => (
          <Link
            key={id}
            href={href}
            aria-current={current === id ? 'page' : undefined}
            className={`flex min-h-14 flex-col items-center justify-center gap-1 px-2 py-2 text-[10px] font-semibold transition ${current === id ? 'text-[#173b55]' : 'text-[#87919b]'}`}
          >
            <Icon size={19} strokeWidth={current === id ? 2.4 : 1.8} />
            {label}
          </Link>
        ))}
      </nav>
    </header>
  )
}
