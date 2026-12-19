'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Bell, CalendarClock, CalendarPlus, Check, Megaphone, Plus, Trash2, X } from 'lucide-react'
import { ApiError, createNotice, deleteNotice, fetchInbox, markNoticesRead, type Inbox } from '@/lib/api'
import { ROLE_LABEL, canPostNotices, getsBookingAlerts } from '@/lib/permissions'
import type { Notice, SessionUser } from '@/lib/types'
import { PushToggle } from './push-toggle'
import { Spinner, ToastStack, formatShort, inputClass, primaryButton, textareaClass, type Toast } from './ui-bits'

const POLL_MS = 60_000

function when(iso: string) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const time = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  const days = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 86_400_000)
  if (days <= 0) return `hoje, ${time}`
  if (days === 1) return `ontem, ${time}`
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + `, ${time}`
}

const label = (n: Notice) => (n.tipo === 'agendamento' ? `${n.titulo}: ${n.mensagem.split('\n')[0]}` : `Novo comunicado: ${n.titulo}`)

/** Sino do cabeçalho: caixa de entrada de comunicados (lidos e não lidos) + visitas que precisam de situação. */
export function NotificationCenter({ user }: { user: SessionUser }) {
  const [inbox, setInbox] = useState<Inbox | null>(null)
  const [open, setOpen] = useState(false)
  const [selectedNotice, setSelectedNotice] = useState<Notice | null>(null)
  const [composing, setComposing] = useState(false)
  const [toasts, setToasts] = useState<Toast[]>([])
  const box = useRef<HTMLDivElement>(null)
  const seen = useRef<Set<string> | null>(null)
  const toastId = useRef(0)
  const canPost = canPostNotices(user.role)

  const notify = useCallback((message: string, tone: Toast['tone'] = 'success') => {
    const id = ++toastId.current
    setToasts((l) => [...l.slice(-2), { id, tone, message }])
    window.setTimeout(() => setToasts((l) => l.filter((t) => t.id !== id)), 7000)
  }, [])

  const apply = useCallback((next: Inbox) => setInbox(next), [])

  const load = useCallback(async () => {
    try {
      const next = await fetchInbox()
      const unread = next.notices.filter((n) => !n.lido)
      if (seen.current === null) {
        // Primeira carga da sessão da página: resume o que está pendente.
        seen.current = new Set(next.notices.map((n) => n.id))
        // Avisa uma vez por comunicado nesta sessão do navegador (não repete a cada página aberta).
        let told: string[] = []
        try { told = JSON.parse(sessionStorage.getItem('seals:told') ?? '[]') } catch {}
        const fresh = unread.filter((n) => !told.includes(n.id))
        try { sessionStorage.setItem('seals:told', JSON.stringify(unread.map((n) => n.id))) } catch {}
        if (fresh.length) notify(fresh.length === 1 ? label(fresh[0]) : `Você tem ${unread.length} notificações não lidas.`)
        if (next.pending.length) {
          const key = `seals:pend:${new Date().toDateString()}`
          let shown = false
          try { shown = sessionStorage.getItem(key) === '1'; sessionStorage.setItem(key, '1') } catch {}
          if (!shown) notify(next.pending.length === 1 ? 'Uma visita já passou e precisa da situação atualizada.' : `${next.pending.length} visitas já passaram e precisam da situação atualizada.`, 'error')
        }
      } else {
        unread.filter((n) => !seen.current!.has(n.id)).forEach((n) => notify(label(n)))
        try { sessionStorage.setItem('seals:told', JSON.stringify(unread.map((n) => n.id))) } catch {}
        next.notices.forEach((n) => seen.current!.add(n.id))
      }
      setInbox(next)
    } catch {
      /* sem rede: tenta de novo no próximo ciclo */
    }
  }, [notify])

  useEffect(() => {
    load()
    const tick = () => !document.hidden && load()
    const id = window.setInterval(tick, POLL_MS)
    window.addEventListener('focus', tick)
    return () => {
      window.clearInterval(id)
      window.removeEventListener('focus', tick)
    }
  }, [load])

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (selectedNotice) setSelectedNotice(null)
      else if (!composing) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, composing, selectedNotice])

  const unread = inbox?.notices.filter((n) => !n.lido) ?? []
  const read = inbox?.notices.filter((n) => n.lido) ?? []
  const pending = inbox?.pending ?? []
  const badge = unread.length + pending.length

  async function markRead(ids: string[]) {
    if (!ids.length) return
    setInbox((cur) => (cur ? { ...cur, notices: cur.notices.map((n) => (ids.includes(n.id) ? { ...n, lido: true } : n)) } : cur))
    try { apply(await markNoticesRead(ids)) } catch { /* mantém o estado otimista; sincroniza no próximo ciclo */ }
  }

  function toggle(n: Notice) {
    setSelectedNotice(n)
    if (!n.lido) markRead([n.id])
  }

  async function remove(n: Notice) {
    try {
      apply(await deleteNotice(n.id))
      notify('Comunicado apagado.')
    } catch (e) {
      notify(e instanceof ApiError ? e.message : 'Não foi possível apagar.', 'error')
    }
  }

  const canDelete = (n: Notice) => n.tipo === 'comunicado' && (user.role === 'admin' || user.role === 'gerente' || n.autorUsuario.toLowerCase() === user.usuario.toLowerCase())

  const NoticeItem = ({ n }: { n: Notice }) => {
    return (
      <li className={`group relative ${n.lido ? '' : 'bg-[#f4f8fa]'}`}>
        <button onClick={() => toggle(n)} className="flex w-full gap-3 px-4 py-3 text-left transition hover:bg-[#f7f9f8]">
          <span className={`mt-1.5 size-2 shrink-0 rounded-full ${n.lido ? 'bg-transparent ring-1 ring-[#d5d9dd]' : 'bg-[#2f7a62]'}`} aria-label={n.lido ? 'Lido' : 'Não lido'} />
          <span className="min-w-0 flex-1">
            <span className={`flex items-center gap-1.5 text-[12px] leading-snug ${n.lido ? 'font-medium text-[#5d6e7d]' : 'font-bold text-[#1c2d3d]'}`}>
              {n.tipo === 'agendamento' && <CalendarPlus size={13} className="shrink-0 text-[#315b71]" aria-hidden />}
              {n.titulo}
            </span>
            <span className="mt-1 block line-clamp-2 whitespace-pre-line text-[11px] leading-relaxed text-[#6f7c88]">{n.mensagem}</span>
            <span className="mt-1.5 block text-[10px] text-[#9aa1aa]">{n.tipo === 'agendamento' ? 'Por ' : ''}{n.autor} · {ROLE_LABEL[n.autorPapel] ?? n.autorPapel} · {when(n.criadoEm)}</span>
          </span>
        </button>
      </li>
    )
  }

  return (
    <div ref={box} className="relative">
      <ToastStack position="bottom" toasts={toasts} onDismiss={(id) => setToasts((l) => l.filter((t) => t.id !== id))} />
      <button
        onClick={() => setOpen((v) => !v)}
        aria-label={badge ? `Notificações: ${badge} para ver` : 'Notificações'}
        aria-expanded={open}
        title="Notificações"
        className={`relative rounded-xl border p-2.5 transition ${open ? 'border-[#cfdce4] bg-[#eef3f6] text-[#173b55]' : 'border-[#eceef1] text-[#75808c] hover:bg-[#f7f8f9]'}`}
      >
        <Bell size={17} />
        {badge > 0 && <span className="absolute -right-1.5 -top-1.5 flex min-w-[18px] items-center justify-center rounded-full bg-[#d9593b] px-1 text-[10px] font-bold leading-[18px] text-white ring-2 ring-[#fcfcfa]">{badge > 9 ? '9+' : badge}</span>}
      </button>

      {open && (
        <div className="toast-in fixed inset-x-3 top-[72px] z-40 overflow-hidden rounded-2xl border border-[#e4e4df] bg-white shadow-[0_20px_50px_rgba(23,43,59,0.2)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2.5 sm:w-[410px]">
          <div className="flex items-center justify-between gap-2 border-b border-[#eef0ee] px-4 py-3">
            <h2 className="text-[13px] font-bold text-[#1c2d3d]">Notificações</h2>
            <div className="flex items-center gap-1">
              {unread.length > 0 && (
                <button onClick={() => markRead(unread.map((n) => n.id))} className="flex h-8 items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold text-[#477c68] hover:bg-[#eff6f2]"><Check size={13} /> Marcar lidos</button>
              )}
              {canPost && (
                <button onClick={() => setComposing(true)} className="flex h-8 items-center gap-1 rounded-lg bg-[#173b55] px-3 text-[11px] font-semibold text-white hover:bg-[#214d69]"><Plus size={13} /> Comunicado</button>
              )}
            </div>
          </div>

          <div className="max-h-[min(70vh,520px)] overflow-y-auto">
            {!inbox ? (
              <div className="flex justify-center p-8 text-[#9aa1aa]"><Spinner /></div>
            ) : badge === 0 && read.length === 0 ? (
              <div className="flex flex-col items-center px-6 py-10 text-center">
                <span className="mb-3 flex size-11 items-center justify-center rounded-full bg-[#f1f4f5] text-[#81909a]"><Bell size={19} /></span>
                <p className="text-[13px] font-semibold text-[#48596a]">Tudo em dia</p>
                <p className="mt-1 text-[11px] text-[#9aa1aa]">Nenhum comunicado ou pendência por enquanto.</p>
              </div>
            ) : (
              <>
                {pending.length > 0 && (
                  <section aria-label="Visitas para atualizar">
                    <p className="flex items-center gap-1.5 bg-[#fdf8ec] px-4 py-2 text-[10px] font-bold uppercase tracking-[0.1em] text-[#8a6a22]"><CalendarClock size={12} /> Atualize a situação · {pending.length}</p>
                    <ul className="divide-y divide-[#f3efe3]">
                      {pending.map((p) => (
                        <li key={p.id}>
                          <Link href={`/?data=${p.data}`} onClick={() => setOpen(false)} className="block px-4 py-3 transition hover:bg-[#fffbf1]">
                            <span className="block text-[12px] font-semibold text-[#1c2d3d]">Visita com {p.cliente}</span>
                            <span className="mt-0.5 block text-[11px] text-[#8a6a22]">{formatShort(p.data)} às {p.hora} · ainda consta como “Agendada”. Informe se foi realizada, cancelada ou reagendada.</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
                {unread.length > 0 && (
                  <section aria-label="Não lidos">
                    <p className="flex items-center gap-1.5 bg-[#f4f8fa] px-4 py-2 text-[10px] font-bold uppercase tracking-[0.1em] text-[#315b71]"><Megaphone size={12} /> Não lidos · {unread.length}</p>
                    <ul className="divide-y divide-[#eef0ee]">{unread.map((n) => <NoticeItem key={n.id} n={n} />)}</ul>
                  </section>
                )}
                {read.length > 0 && (
                  <section aria-label="Lidos">
                    <p className="border-t border-[#eef0ee] bg-[#fafaf8] px-4 py-2 text-[10px] font-bold uppercase tracking-[0.1em] text-[#9aa1aa]">Já lidos · {read.length}</p>
                    <ul className="divide-y divide-[#eef0ee]">{read.map((n) => <NoticeItem key={n.id} n={n} />)}</ul>
                  </section>
                )}
              </>
            )}
          </div>
          {getsBookingAlerts(user.role) && <PushToggle notify={notify} />}
        </div>
      )}

      {selectedNotice && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-[#12202c]/40 p-4 backdrop-blur-[2px] sm:items-center" onMouseDown={(e) => e.target === e.currentTarget && setSelectedNotice(null)}>
          <div role="dialog" aria-modal="true" aria-label={selectedNotice.titulo} className="toast-in w-full max-w-[520px] rounded-2xl border border-[#e4e4df] bg-[#fcfcfa] p-6 shadow-[0_20px_60px_rgba(23,43,59,0.25)]">
            <div className="flex items-start justify-between gap-4">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#edf5ef] text-[#3e806c]">
                  {selectedNotice.tipo === 'agendamento' ? <CalendarPlus size={18} /> : <Megaphone size={18} />}
                </span>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#8a959f]">{selectedNotice.tipo === 'agendamento' ? 'Novo agendamento' : 'Comunicado'}</p>
                  <h2 className="mt-1 text-[17px] font-bold leading-snug text-[#1c2d3d]">{selectedNotice.titulo}</h2>
                </div>
              </div>
              <button type="button" onClick={() => setSelectedNotice(null)} aria-label="Fechar" className="shrink-0 rounded-md p-1 text-[#8a959f] hover:bg-[#f1f2f0]"><X size={16} /></button>
            </div>
            <div className="mt-5 max-h-[45vh] overflow-y-auto rounded-xl border border-[#eceeea] bg-white px-5 py-4 text-[13px] leading-6 whitespace-pre-line text-[#4f5d6d]">
              {selectedNotice.mensagem}
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-[10px] text-[#9aa1aa]">
                {selectedNotice.tipo === 'agendamento' ? 'Por ' : ''}{selectedNotice.autor} · {ROLE_LABEL[selectedNotice.autorPapel] ?? selectedNotice.autorPapel} · {when(selectedNotice.criadoEm)}
              </p>
              {selectedNotice.tipo === 'comunicado' && (
                <p className="text-[10px] text-[#9aa1aa]">Será apagado 15 dias após a chegada.</p>
              )}
            </div>
            <div className="mt-5 flex justify-end gap-2">
              {canDelete(selectedNotice) && (
                <button type="button" onClick={async () => { await remove(selectedNotice); setSelectedNotice(null) }} className="flex h-10 items-center gap-1.5 rounded-xl px-3 text-[12px] font-semibold text-[#b6533a] hover:bg-[#fdf3f0]"><Trash2 size={14} /> Apagar</button>
              )}
              {selectedNotice.tipo === 'agendamento' && selectedNotice.data && (
                <Link href={`/?data=${selectedNotice.data}`} onClick={() => { setSelectedNotice(null); setOpen(false) }} className="flex h-10 items-center rounded-xl bg-[#173b55] px-4 text-[12px] font-semibold text-white hover:bg-[#214d69]">Ver no dia {formatShort(selectedNotice.data)}</Link>
              )}
              {selectedNotice.tipo === 'comunicado' && (
                <button type="button" onClick={() => setSelectedNotice(null)} className="h-10 rounded-xl bg-[#173b55] px-4 text-[12px] font-semibold text-white hover:bg-[#214d69]">Fechar</button>
              )}
            </div>
          </div>
        </div>
      )}

      {composing && (
        <Composer
          onClose={() => setComposing(false)}
          onSend={async (titulo, mensagem) => {
            const next = await createNotice(titulo, mensagem)
            apply(next)
            next.notices.forEach((n) => seen.current?.add(n.id))
            setComposing(false)
            notify('Comunicado publicado para todos.')
          }}
        />
      )}
    </div>
  )
}

function Composer({ onClose, onSend }: { onClose: () => void; onSend: (titulo: string, mensagem: string) => Promise<void> }) {
  const [titulo, setTitulo] = useState('')
  const [mensagem, setMensagem] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onClose])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await onSend(titulo.trim(), mensagem.trim())
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Não foi possível publicar. Tente novamente.')
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#12202c]/40 p-4 backdrop-blur-[2px] sm:items-center" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <form onSubmit={submit} role="dialog" aria-modal="true" aria-label="Novo comunicado" className="toast-in w-full max-w-[460px] rounded-2xl border border-[#e4e4df] bg-[#fcfcfa] p-6 shadow-[0_20px_60px_rgba(23,43,59,0.25)]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-[17px] font-bold text-[#1c2d3d]"><Megaphone size={17} className="text-[#2f7a62]" /> Novo comunicado</h2>
            <p className="mt-1 text-[12px] text-[#7d847f]">Aparece como notificação para todos os usuários.</p>
            <p className="mt-1 text-[10px] text-[#9aa1aa]">Será apagado 15 dias após a data de chegada.</p>
          </div>
          <button type="button" onClick={onClose} disabled={busy} aria-label="Fechar" className="rounded-md p-1 text-[#8a959f] hover:bg-[#f1f2f0]"><X size={16} /></button>
        </div>
        <label className="mt-5 block text-[12px] font-semibold text-[#4f5d6d]">
          Título
          <input autoFocus maxLength={80} required value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Ex.: Reunião de segunda às 9h" className={`mt-1.5 ${inputClass.replace('h-12', 'h-10')}`} />
        </label>
        <label className="mt-3.5 block text-[12px] font-semibold text-[#4f5d6d]">
          Mensagem
          <textarea rows={5} maxLength={1000} required value={mensagem} onChange={(e) => setMensagem(e.target.value)} placeholder="Escreva o comunicado…" className={`mt-1.5 ${textareaClass}`} />
          <span className="mt-1 block text-right text-[10px] font-normal text-[#9aa1aa]">{mensagem.length}/1000</span>
        </label>
        {error && <p role="alert" className="mt-2 text-[11px] font-medium text-[#a94a31]">{error}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={busy} className="h-10 rounded-xl px-4 text-[12px] font-semibold text-[#78838f] hover:bg-[#f6f7f8] disabled:opacity-60">Cancelar</button>
          <button type="submit" disabled={busy || !titulo.trim() || !mensagem.trim()} className={primaryButton.replace('h-11', 'h-10')}>
            {busy ? <><Spinner className="size-3.5" /> Publicando…</> : <><Megaphone size={14} /> Publicar</>}
          </button>
        </div>
      </form>
    </div>
  )
}
