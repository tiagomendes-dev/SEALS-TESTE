'use client'

import { useEffect, useRef, useState } from 'react'
import { CalendarDays, CheckCircle2, Plus, RefreshCw, ArrowRight, Users } from 'lucide-react'
import { ApiError, deleteAppointment, createAppointment, reschedule, setStatus, updateAppointment } from '@/lib/api'
import { toIsoDate } from '@/lib/agenda'
import { useAgenda } from '@/lib/use-agenda'
import type { AgendaData, Appointment, AppointmentInput, SessionUser, Status } from '@/lib/types'
import { AgendaView } from './agenda-view'
import { SiteHeader } from './site-header'
import { VisitForm } from './visit-form'
import { canDeleteVisits } from '@/lib/permissions'
import { ToastStack, formatShort, type Toast } from './ui-bits'

type Tab = 'agenda' | 'novo'

export function AppointmentDashboard({ user, initialDate = '' }: { user: SessionUser; initialDate?: string }) {
  const { data, loadError, sync, syncedAt, refresh, retry, applyData, begin } = useAgenda()

  const [activeTab, setActiveTab] = useState<Tab>('agenda')
  const [today, setToday] = useState('')
  const [selectedDate, setSelectedDate] = useState('')
  const [editing, setEditing] = useState<Appointment | null>(null)
  const [toasts, setToasts] = useState<Toast[]>([])
  const toastId = useRef(0)

  useEffect(() => {
    const now = toIsoDate(new Date())
    setToday(now)
    setSelectedDate(initialDate || now) // vindo de um aviso, abre direto no dia da visita pendente
  }, [initialDate])

  function dismissToast(id: number) {
    setToasts((list) => list.filter((t) => t.id !== id))
  }

  function notify(message: string, tone: Toast['tone'] = 'success') {
    const id = ++toastId.current
    setToasts((list) => [...list.slice(-2), { id, tone, message }])
    window.setTimeout(() => dismissToast(id), tone === 'error' ? 6000 : 4000)
  }

  function goAgenda() {
    setEditing(null)
    setActiveTab('agenda')
  }

  function startNewVisit() {
    setEditing(null)
    setActiveTab('novo')
  }

  // As funções abaixo lançam ApiError; quem chama (formulário/cartão) mostra a mensagem.
  async function submitAppointment(input: AppointmentInput, editingId: string | null) {
    const result = editingId ? await updateAppointment(editingId, input) : await createAppointment(input)
    applyData(result.data as AgendaData)
    setSelectedDate(input.data)
    setEditing(null)
    setActiveTab('agenda')
    notify(editingId ? 'Visita atualizada na planilha.' : 'Visita cadastrada e adicionada à agenda.')
  }

  async function changeStatus(id: string, status: Exclude<Status, 'Reagendada'>) {
    // Atualização otimista: a tela muda na hora; se a planilha recusar (ex.: conflito de fechamento), volta ao que era.
    const tx = begin((d) => ({
      ...d,
      appointments: d.appointments.map((a) => (a.id === id ? { ...a, status, statusAt: new Date().toISOString() } : a)),
    }))
    try {
      const result = await setStatus(id, status)
      tx.commit(result.data)
      notify(`Visita marcada como ${status.toLowerCase()}.`)
    } catch (err) {
      tx.rollback()
      notify(err instanceof ApiError ? err.message : 'Não foi possível atualizar. Tente novamente.', 'error')
    }
  }

  async function rescheduleVisit(id: string, date: string, time: string) {
    const result = await reschedule(id, date, time)
    applyData(result.data)
    notify(`Visita reagendada para ${formatShort(date)} às ${time}. A original ficou registrada como reagendada.`)
  }

  async function removeAppointment(id: string) {
    const result = await deleteAppointment(id)
    applyData(result.data)
    setEditing(null)
    setActiveTab('agenda')
    notify('Visita excluída da planilha.')
  }

  const ready = Boolean(data && today && selectedDate)
  // Canceladas e reagendadas não contam como visita; realizadas de hoje continuam contando.
  const live = data ? data.appointments.filter((a) => a.status === 'Agendada' || a.status === 'Realizada') : []
  const todayCount = live.filter((a) => a.date === today).length
  const upcomingClosings = live.filter((a) => a.closing && a.status === 'Agendada' && a.date >= today).length
  const weekEnd = today ? toIsoDate(new Date(new Date(`${today}T12:00:00`).getTime() + 6 * 86_400_000)) : ''
  const weekCount = live.filter((a) => a.date >= today && a.date <= weekEnd).length

  return (
    <div className="min-h-screen bg-[#f3f2ee] text-[#202b3b]">
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
      <SiteHeader current="agenda" user={user} sync={sync} syncedAt={syncedAt} onRefresh={() => refresh(false)} />

      <main className="mx-auto max-w-[1380px] px-4 py-6 pb-24 md:px-8 md:py-9 md:pb-9">
        <div className="mb-8 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-[28px] font-bold tracking-[-1px] text-[#1c2d3d] md:text-[32px]">Agendamentos</h1>
            <p className="mt-1 text-[13px] text-[#7d847f]">Organize visitas, acompanhe clientes e feche bons negócios.</p>
          </div>
          {activeTab === 'agenda' && (
            <button onClick={startNewVisit} className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#173b55] px-5 text-[13px] font-semibold text-white shadow-[0_4px_10px_rgba(23,59,85,0.12)] transition hover:bg-[#214d69] sm:w-auto"><Plus size={17} /> Nova visita</button>
          )}
        </div>

        <div className="mb-7 grid grid-cols-3 overflow-hidden rounded-xl border border-[#e4e4df] bg-[#fcfcfa] sm:divide-x sm:divide-[#e8e8e2]">
          <div className="flex min-w-0 flex-col items-center gap-2 px-2 py-3 sm:flex-row sm:gap-3 sm:px-5 md:py-4">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#edf3f5] text-[#315b71]"><CalendarDays size={17} /></span>
            <div className="min-w-0 text-center sm:text-left"><p className="truncate text-[9px] font-medium text-[#858b87] sm:text-[11px]">Visitas hoje</p><p className="mt-0.5 text-[18px] font-bold tracking-[-0.5px] sm:text-[21px]">{ready ? todayCount : '–'}<span className="hidden text-[11px] font-medium tracking-normal text-[#9299a3] md:ml-1.5 md:inline">agendadas</span></p></div>
          </div>
          <div className="flex min-w-0 flex-col items-center gap-2 px-2 py-3 sm:flex-row sm:gap-3 sm:px-5 md:py-4">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#edf5ef] text-[#4a8a6c]"><CheckCircle2 size={17} /></span>
            <div className="min-w-0 text-center sm:text-left"><p className="truncate text-[9px] font-medium text-[#858b87] sm:text-[11px]">Em fechamento</p><p className="mt-0.5 text-[18px] font-bold tracking-[-0.5px] sm:text-[21px]">{ready ? upcomingClosings : '–'}<span className="hidden text-[11px] font-medium tracking-normal text-[#9299a3] md:ml-1.5 md:inline">oportunidades</span></p></div>
          </div>
          <div className="flex min-w-0 flex-col items-center gap-2 px-2 py-3 sm:flex-row sm:gap-3 sm:px-5 md:py-4">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#f4f0e8] text-[#9a7a55]"><Users size={17} /></span>
            <div className="min-w-0 text-center sm:text-left"><p className="truncate text-[9px] font-medium text-[#858b87] sm:text-[11px]">Próximos 7 dias</p><p className="mt-0.5 text-[18px] font-bold tracking-[-0.5px] sm:text-[21px]">{ready ? weekCount : '–'}<span className="hidden text-[11px] font-medium tracking-normal text-[#9299a3] md:ml-1.5 md:inline">visitas</span></p></div>
          </div>
        </div>

        <div className="mb-5 flex items-center justify-between border-b border-[#e7e9ed]">
          <div className="flex gap-6">
            {([
              ['agenda', CalendarDays, 'Agenda'],
              ['novo', Plus, 'Cadastrar visita'],
            ] as const).map(([tab, Icon, label]) => (
              <button key={tab} onClick={() => (tab === 'novo' ? startNewVisit() : goAgenda())} className={`relative flex items-center gap-2 py-3.5 text-[13px] font-semibold transition ${activeTab === tab ? 'text-[#173b55]' : 'text-[#8c949e] hover:text-[#465564]'}`}>
                <Icon size={16} /> {label}
                {activeTab === tab && <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#3e806c]" />}
              </button>
            ))}
          </div>
          <span className="hidden text-[11px] text-[#9aa1aa] sm:block">Visualização da equipe</span>
        </div>

        {loadError && !data ? (
          <div className="flex min-h-[280px] flex-col items-center justify-center rounded-2xl border border-[#e9ebef] bg-white px-6 text-center">
            <span className="mb-3 flex size-11 items-center justify-center rounded-full bg-[#fdf3f0] text-[#c0725b]"><RefreshCw size={19} /></span>
            <p className="text-[13px] font-semibold text-[#48596a]">{loadError.code === 'NOT_CONFIGURED' ? 'Conecte a planilha para começar' : 'Não foi possível abrir a agenda'}</p>
            <p className="mt-1 max-w-[460px] text-[11px] leading-relaxed text-[#9aa1aa]">{loadError.message}</p>
            <button onClick={retry} className="mt-4 text-[11px] font-semibold text-[#477c68] hover:underline">Tentar novamente <ArrowRight className="ml-1 inline" size={12} /></button>
          </div>
        ) : !ready ? (
          <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_280px]" aria-busy="true" aria-label="Carregando agenda">
            <div className="h-[340px] animate-pulse rounded-2xl border border-[#e9ebef] bg-white" />
            <div className="hidden h-[340px] animate-pulse rounded-2xl border border-[#e9ebef] bg-white xl:block" />
          </div>
        ) : activeTab === 'agenda' ? (
          <AgendaView
            appointments={data!.appointments}
            brokers={data!.brokers}
            user={user}
            selectedDate={selectedDate}
            today={today}
            onSelectDate={setSelectedDate}
            onNew={startNewVisit}
            onEdit={(a) => { setEditing(a); setActiveTab('novo') }}
            onSetStatus={changeStatus}
            onReschedule={rescheduleVisit}
          />
        ) : (
          <VisitForm
            key={editing?.id ?? 'new'}
            data={data!}
            editing={editing}
            defaultDate={selectedDate}
            lockedBroker={user.role === 'corretor' || user.role === 'coordenador' || user.role === 'gerente' ? user.corretor : ''}
            onSubmit={submitAppointment}
            onDelete={canDeleteVisits(user.role) ? removeAppointment : undefined}
            onCancel={goAgenda}
          />
        )}

        <footer className="mt-10 border-t border-[#e7e9ed] py-5 text-center text-[10px] text-[#a0a7b0] sm:text-left"><span>Tiaguinho Trem Bala - Equipe SEALS</span></footer>
      </main>
    </div>
  )
}
