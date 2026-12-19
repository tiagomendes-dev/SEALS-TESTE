'use client'

import { useMemo, useState } from 'react'
import {
  ArrowDownUp,
  ArrowRight,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  House,
  MapPin,
  MessageCircle,
  Pencil,
  Search,
  SlidersHorizontal,
  Users,
} from 'lucide-react'
import { ApiError } from '@/lib/api'
import { canManageAllVisits } from '@/lib/permissions'
import { toIsoDate } from '@/lib/agenda'
import { STATUSES, type Appointment, type SessionUser, type Status } from '@/lib/types'
import { Notice, STATUS_COLOR, STATUS_PILL, Spinner, capitalizeFirst, formatDay, formatShort, inputClass, profileTags } from './ui-bits'

type Props = {
  appointments: Appointment[]
  brokers: string[]
  user: SessionUser
  selectedDate: string
  today: string
  onSelectDate: (date: string) => void
  onNew: () => void
  onEdit: (appointment: Appointment) => void
  onSetStatus: (id: string, status: Exclude<Status, 'Reagendada'>) => Promise<void>
  onReschedule: (id: string, date: string, time: string) => Promise<void>
}

function AppointmentCard({
  item,
  index,
  isLast,
  today,
  rescheduledTo,
  rescheduledFrom,
  onEdit,
  onSetStatus,
  onReschedule,
  onGoToDate,
  canManage,
}: {
  canManage: boolean
  item: Appointment
  index: number
  isLast: boolean
  today: string
  rescheduledTo?: Appointment
  rescheduledFrom?: Appointment
  onEdit: () => void
  onSetStatus: (status: Exclude<Status, 'Reagendada'>) => Promise<void>
  onReschedule: (date: string, time: string) => Promise<void>
  onGoToDate: (date: string) => void
}) {
  const [busy, setBusy] = useState(false)
  const [panel, setPanel] = useState(false)
  const [newDate, setNewDate] = useState(item.date)
  const [newTime, setNewTime] = useState(item.time)
  const [panelError, setPanelError] = useState<ApiError | null>(null)

  const overdue = item.status === 'Agendada' && item.date < today
  const inactive = item.status === 'Cancelada' || item.status === 'Reagendada'
  const dot = item.status === 'Cancelada' ? 'bg-[#cfd3d8]' : item.status === 'Reagendada' ? 'bg-[#e2c27c]' : item.closing ? 'bg-[#55a17e]' : 'bg-[#547c99]'

  async function changeStatus(next: Status) {
    if (next === item.status) return
    if (next === 'Reagendada') {
      setNewDate(item.date)
      setNewTime(item.time)
      setPanelError(null)
      setPanel(true)
      return
    }
    setPanel(false)
    setBusy(true)
    try {
      await onSetStatus(next)
    } finally {
      setBusy(false)
    }
  }

  async function confirmReschedule() {
    setBusy(true)
    setPanelError(null)
    try {
      await onReschedule(newDate, newTime)
      setPanel(false)
    } catch (err) {
      setPanelError(err instanceof ApiError ? err : new ApiError('INTERNAL', 'Não foi possível reagendar. Tente novamente.'))
    } finally {
      setBusy(false)
    }
  }

  const small = inputClass.replace('h-12', 'h-10')

  return (
    <article className={`group px-4 py-4 transition hover:bg-[#fafbf9] sm:px-5 ${inactive ? 'bg-[#fbfbf9]' : ''}`}>
      <div className="flex gap-4 sm:gap-5">
        <div className="w-[50px] shrink-0 pt-0.5 text-right">
          <p className={`text-[13px] font-bold tabular-nums ${inactive ? 'text-[#a0a7b0]' : 'text-[#34485a]'}`}>{item.time}</p>
          <p className="mt-1 text-[9px] text-[#a0a7b0]">{index === 0 ? 'início' : 'visita'}</p>
        </div>
        <div className="relative flex w-4 shrink-0 flex-col items-center">
          <span className={`z-[1] mt-1 size-2.5 rounded-full ring-4 ring-white ${dot}`} />
          {!isLast && <span className="absolute top-4 h-[calc(100%+1.5rem)] w-px bg-[#e9edef]" />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className={`text-[13px] font-bold ${item.status === 'Cancelada' ? 'text-[#9aa1aa] line-through decoration-[#d9805f]/60' : inactive ? 'text-[#7c8692]' : 'text-[#293b4d]'}`}>{item.client}</h4>
            {item.closing && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#edf6f0] px-2 py-1 text-[9px] font-semibold text-[#448063]">
                <Check size={10} /> Fechamento
              </span>
            )}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[10px] text-[#838c97]">
            <span className="flex items-center gap-1"><House size={11} />{item.property}</span>
            <span className="flex items-center gap-1"><Users size={11} />{item.broker}</span>
            <span className="flex items-center gap-1"><MapPin size={11} />{item.type}</span>
          </div>
          {profileTags(item).length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {profileTags(item).map((tag) => (
                <span key={tag} className="rounded-full bg-[#f1f5f7] px-2.5 py-1 text-[10px] font-medium text-[#5d6e7d]">{tag}</span>
              ))}
            </div>
          )}
          {item.notes && <p className="mt-2.5 rounded-lg bg-[#f7f8f9] px-3 py-2 text-[10px] leading-relaxed text-[#838c97]">{item.notes}</p>}

          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
            <label className="flex items-center gap-2 text-[10px] font-medium text-[#838c97]">
              Situação
              <span className="relative inline-flex items-center">
                <select
                  value={item.status}
                  disabled={busy || !canManage || item.status === 'Reagendada'}
                  onChange={(e) => changeStatus(e.target.value as Status)}
                  aria-label={`Situação da visita de ${item.client}`}
                  className={`h-10 appearance-none rounded-lg border pl-3 pr-7 text-base font-semibold outline-none transition focus-visible:ring-2 focus-visible:ring-[#173b55]/30 disabled:cursor-default sm:h-8 sm:text-[11px] ${STATUS_PILL[item.status]}`}
                >
                  {STATUSES.map((st) => (
                    <option key={st} value={st} disabled={st === 'Reagendada' && item.status === 'Reagendada'}>
                      {st}
                    </option>
                  ))}
                </select>
                {busy ? <Spinner className="pointer-events-none absolute right-2 size-3" /> : <ChevronDown size={12} className="pointer-events-none absolute right-2 opacity-60" />}
              </span>
            </label>
            {overdue && <span className="rounded-full bg-[#fbf3e1] px-2.5 py-1 text-[10px] font-semibold text-[#8a6a22]">Visita já passou · atualize a situação</span>}
            {item.status === 'Reagendada' && (
              <span className="text-[10px] text-[#8a6a22]">
                {rescheduledTo ? (
                  <button onClick={() => onGoToDate(rescheduledTo.date)} className="font-semibold underline underline-offset-2">
                    Reagendada para {formatShort(rescheduledTo.date)} às {rescheduledTo.time}
                  </button>
                ) : (
                  'Reagendada'
                )}
              </span>
            )}
            {rescheduledFrom && (
              <button onClick={() => onGoToDate(rescheduledFrom.date)} className="text-[10px] font-medium text-[#8a6a22] underline underline-offset-2">
                Reagendada do dia {formatShort(rescheduledFrom.date)} às {rescheduledFrom.time}
              </button>
            )}
          </div>
        </div>
        {canManage && <div className="flex shrink-0 items-start gap-1.5 self-center">
          <button onClick={onEdit} aria-label={`Editar visita de ${item.client}`} title="Editar dados da visita" className="flex size-10 items-center justify-center rounded-lg border border-[#e9ebef] text-[#657384] transition hover:bg-[#f8f9fa] sm:size-8">
            <Pencil size={14} />
          </button>
          <a href={`https://wa.me/55${item.phone.replace(/\D/g, '')}`} target="_blank" rel="noreferrer" aria-label={`Abrir WhatsApp de ${item.client}`} title="Abrir WhatsApp" className="flex size-10 items-center justify-center rounded-lg border border-[#e8efeb] text-[#5c9278] transition hover:bg-[#eff6f1] sm:size-8">
            <MessageCircle size={15} />
          </a>
        </div>}
      </div>

      {panel && (
        <div role="group" aria-label="Reagendar visita" className="mt-4 rounded-xl border border-[#efe1c3] bg-[#fdf8ec] p-4 sm:ml-[86px]">
          <p className="text-[12px] font-semibold text-[#6f5518]">Reagendar visita de {item.client}</p>
          <p className="mt-1 text-[10px] leading-relaxed text-[#8a6a22]">A visita atual fica registrada como “Reagendada” e uma nova visita é criada na data escolhida.</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="block text-[11px] font-semibold text-[#6f5518]">Nova data
              <input type="date" value={newDate} onChange={(e) => setNewDate(e.target.value)} className={`mt-1.5 ${small}`} />
            </label>
            <label className="block text-[11px] font-semibold text-[#6f5518]">Novo horário
              <input type="time" value={newTime} onChange={(e) => setNewTime(e.target.value)} className={`mt-1.5 ${small}`} />
            </label>
          </div>
          {panelError && (
            <Notice tone="error" className="mt-3">
              {panelError.message}
              {panelError.code === 'CONFLICT' && panelError.suggestion && (
                <>
                  {' '}
                  <button type="button" onClick={() => { setNewTime(panelError.suggestion!); setPanelError(null) }} className="font-bold underline underline-offset-2">
                    Usar {panelError.suggestion}
                  </button>
                </>
              )}
            </Notice>
          )}
          <div className="mt-3 flex justify-end gap-2">
            <button onClick={() => setPanel(false)} disabled={busy} className="h-9 rounded-lg px-3 text-[11px] font-semibold text-[#78838f] hover:bg-white/70 disabled:opacity-60">Voltar</button>
            <button onClick={confirmReschedule} disabled={busy || !newDate || !newTime} className="flex h-9 items-center gap-1.5 rounded-lg bg-[#173b55] px-4 text-[11px] font-semibold text-white transition hover:bg-[#214d69] disabled:opacity-60">
              {busy && <Spinner className="size-3" />} Confirmar reagendamento
            </button>
          </div>
        </div>
      )}
    </article>
  )
}

export function AgendaView({ appointments, brokers, user, selectedDate, today, onSelectDate, onNew, onEdit, onSetStatus, onReschedule }: Props) {
  const [search, setSearch] = useState('')
  const [brokerFilter, setBrokerFilter] = useState('Todos os corretores')

  const dayAll = useMemo(
    () => appointments.filter((a) => a.date === selectedDate).sort((a, b) => a.time.localeCompare(b.time)),
    [appointments, selectedDate],
  )
  const dayAppointments = useMemo(
    () =>
      dayAll
        .filter((a) => brokerFilter === 'Todos os corretores' || a.broker === brokerFilter)
        .filter((a) => `${a.client} ${a.phone} ${a.property} ${a.broker}`.toLowerCase().includes(search.toLowerCase())),
    [dayAll, brokerFilter, search],
  )
  const byId = useMemo(() => new Map(appointments.map((a) => [a.id, a])), [appointments])
  const daysWithAppointments = useMemo(() => new Set(appointments.map((a) => a.date)), [appointments])
  const dayLive = dayAll.filter((a) => a.status === 'Agendada' || a.status === 'Realizada')
  const dayClosings = dayLive.filter((a) => a.closing).length

  const selected = new Date(`${selectedDate}T12:00:00`)
  const monthLabel = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(selected)
  const first = new Date(selected.getFullYear(), selected.getMonth(), 1)
  const daysInMonth = new Date(selected.getFullYear(), selected.getMonth() + 1, 0).getDate()
  const cells = Math.ceil((first.getDay() + daysInMonth) / 7) * 7

  function shiftDay(direction: number) {
    const next = new Date(`${selectedDate}T12:00:00`)
    next.setDate(next.getDate() + direction)
    onSelectDate(toIsoDate(next))
  }

  function shiftMonth(direction: number) {
    const target = new Date(selected.getFullYear(), selected.getMonth() + direction, 1, 12)
    const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate()
    target.setDate(Math.min(selected.getDate(), lastDay))
    onSelectDate(toIsoDate(target))
  }

  return (
    <section aria-label="Agenda de visitas">
      <div className="mb-5 flex flex-col justify-between gap-4 xl:flex-row xl:items-center">
        <div className="flex w-full items-center gap-2 sm:w-auto sm:gap-3">
          <button onClick={() => shiftDay(-1)} aria-label="Dia anterior" className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-[#e8eaee] bg-white text-[#647181] hover:bg-[#f8f9fa] sm:size-9"><ChevronLeft size={16} /></button>
          <div className="min-w-0 flex-1 text-center sm:min-w-[205px] sm:flex-none">
            <h2 className="truncate text-[13px] font-bold text-[#26384a] sm:text-[14px]">
              <span className="sm:hidden">{formatShort(selectedDate)}</span>
              <span className="hidden sm:inline">{formatDay(selectedDate)}</span>
            </h2>
            <p className="mt-0.5 text-[10px] text-[#9ba2ab]">{dayAll.length ? `${dayAll.length} ${dayAll.length === 1 ? 'visita' : 'visitas'} na agenda` : 'Nenhuma visita agendada'}</p>
          </div>
          <button onClick={() => shiftDay(1)} aria-label="Próximo dia" className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-[#e8eaee] bg-white text-[#647181] hover:bg-[#f8f9fa] sm:size-9"><ChevronRight size={16} /></button>
          <button onClick={() => onSelectDate(today)} className="h-11 shrink-0 rounded-lg border border-[#e8eaee] bg-white px-3 text-[11px] font-semibold text-[#687585] hover:bg-[#f8f9fa] sm:ml-1 sm:h-9">Hoje</button>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <label className="relative flex items-center">
            <Search size={15} className="absolute left-3 text-[#a0a7b0]" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar cliente, telefone ou imóvel" aria-label="Buscar cliente, telefone ou imóvel" className="h-11 w-full rounded-xl border border-[#e8eaee] bg-white pl-9 pr-3 text-base outline-none transition placeholder:text-[#a1a8b1] focus:border-[#76998a] sm:h-10 sm:w-[220px] sm:text-[12px]" />
          </label>
          <label className="relative flex items-center">
            <SlidersHorizontal size={14} className="absolute left-3 text-[#8a949f]" />
            <select value={brokerFilter} onChange={(e) => setBrokerFilter(e.target.value)} aria-label="Filtrar por corretor" className="h-11 w-full appearance-none rounded-xl border border-[#e8eaee] bg-white pl-9 pr-8 text-base text-[#617080] outline-none focus:border-[#76998a] sm:h-10 sm:w-[180px] sm:text-[12px]">
              <option>Todos os corretores</option>
              {brokers.map((b) => <option key={b}>{b}</option>)}
            </select>
            <ChevronDown size={13} className="pointer-events-none absolute right-3 text-[#9aa1aa]" />
          </label>
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_280px]">
        <div className="overflow-hidden rounded-[14px] border border-[#e4e4df] bg-[#fff]">
          <div className="flex items-center justify-between border-b border-[#eef0f2] px-5 py-4">
            <div>
              <h3 className="text-[13px] font-bold text-[#2b3c4e]">Programação do dia</h3>
              <p className="mt-1 text-[10px] text-[#9aa1aa]">Encontros da equipe com clientes</p>
            </div>
            <span className="flex items-center gap-1.5 rounded-lg border border-[#e9ebef] px-3 py-2 text-[10px] font-semibold text-[#657384]"><ArrowDownUp size={13} /> Horário</span>
          </div>
          {dayAppointments.length ? (
            <div className="divide-y divide-[#f0f1f3]">
              {dayAppointments.map((item, index) => (
                <AppointmentCard
                  key={item.id}
                  item={item}
                  index={index}
                  isLast={index === dayAppointments.length - 1}
                  today={today}
                  rescheduledTo={item.rescheduledTo ? byId.get(item.rescheduledTo) : undefined}
                  rescheduledFrom={item.rescheduledFrom ? byId.get(item.rescheduledFrom) : undefined}
                  onEdit={() => onEdit(item)}
                  onSetStatus={(status) => onSetStatus(item.id, status)}
                  onReschedule={(date, time) => onReschedule(item.id, date, time)}
                  onGoToDate={onSelectDate}
                  canManage={canManageAllVisits(user.role) || item.broker === user.corretor}
                />
              ))}
            </div>
          ) : (
            <div className="flex min-h-[220px] flex-col items-center justify-center px-6 text-center">
              <span className="mb-3 flex size-11 items-center justify-center rounded-full bg-[#f1f4f5] text-[#81909a]"><CalendarDays size={19} /></span>
              <p className="text-[13px] font-semibold text-[#48596a]">Nenhuma visita por aqui</p>
              <p className="mt-1 text-[11px] text-[#9aa1aa]">Experimente outra data ou cadastre um novo encontro.</p>
              <button onClick={onNew} className="mt-4 text-[11px] font-semibold text-[#477c68] hover:underline">Agendar uma visita <ArrowRight className="ml-1 inline" size={12} /></button>
            </div>
          )}
          <div className="flex items-center justify-between border-t border-[#eef0f2] px-5 py-3 text-[10px] text-[#9aa1aa]">
            <span>Exibindo {dayAppointments.length} de {dayAll.length} visitas</span>
          </div>
        </div>

        <aside className="flex flex-col gap-4">
          <div className="rounded-2xl border border-[#e9ebef] bg-white p-5">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-[12px] font-bold text-[#344456]">{capitalizeFirst(monthLabel)}</h3>
              <div className="flex gap-1">
                <button onClick={() => shiftMonth(-1)} aria-label="Mês anterior" className="rounded-md p-1 text-[#828c97] hover:bg-[#f5f6f7]"><ChevronLeft size={15} /></button>
                <button onClick={() => shiftMonth(1)} aria-label="Próximo mês" className="rounded-md p-1 text-[#828c97] hover:bg-[#f5f6f7]"><ChevronRight size={15} /></button>
              </div>
            </div>
            <div className="grid grid-cols-7 gap-y-2 text-center">
              {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((d, i) => <span key={`${d}-${i}`} className="pb-1 text-[9px] font-semibold text-[#a4abb4]">{d}</span>)}
              {Array.from({ length: cells }, (_, i) => {
                const date = new Date(first.getFullYear(), first.getMonth(), i - first.getDay() + 1, 12)
                const iso = toIsoDate(date)
                const inMonth = date.getMonth() === first.getMonth()
                const active = selectedDate === iso
                const isToday = today === iso
                return (
                  <button key={i} onClick={() => onSelectDate(iso)} aria-label={formatDay(iso)} aria-current={isToday ? 'date' : undefined} className={`relative mx-auto flex size-8 items-center justify-center rounded-full text-[10px] transition min-[380px]:size-10 sm:size-8 ${active ? 'bg-[#173b55] font-semibold text-white' : inMonth ? `${isToday ? 'font-bold text-[#173b55] ring-1 ring-[#173b55]/30' : 'text-[#5f6b78]'} hover:bg-[#f0f3f4]` : 'text-[#c5c9cf]'}`}>
                    {date.getDate()}
                    {daysWithAppointments.has(iso) && <span className={`absolute bottom-0.5 size-1 rounded-full ${active ? 'bg-[#9bd4b4]' : 'bg-[#5a9b7c]'}`} />}
                  </button>
                )
              })}
            </div>
            <div className="mt-4 flex items-center gap-2 border-t border-[#eff0f2] pt-3 text-[9px] text-[#929aa4]"><span className="size-1.5 rounded-full bg-[#5a9b7c]" /> Dia com visitas agendadas</div>
          </div>

          <div className="overflow-hidden rounded-2xl bg-[#173b55] p-5 text-white">
            <div className="mb-4 flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#b6c9d4]">Resumo do dia</span>
              <Clock3 size={16} className="text-[#b3c8d3]" />
            </div>
            <div className="flex items-end gap-2">
              <span className="text-[34px] font-bold leading-none tracking-[-1.5px]">{dayLive.length}</span>
              <span className="pb-0.5 text-[11px] text-[#c3d2da]">{dayLive.length === 1 ? 'encontro' : 'encontros'}</span>
            </div>
            <div className="mt-5 flex items-center justify-between border-t border-white/15 pt-4">
              <div>
                <p className="text-[9px] text-[#b6c9d4]">Primeira visita</p>
                <p className="mt-1 text-[12px] font-semibold">{dayLive[0]?.time ?? '—'}</p>
              </div>
              <div className="text-right">
                <p className="text-[9px] text-[#b6c9d4]">Oportunidades</p>
                <p className="mt-1 text-[12px] font-semibold">{dayClosings} em fechamento</p>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </section>
  )
}
