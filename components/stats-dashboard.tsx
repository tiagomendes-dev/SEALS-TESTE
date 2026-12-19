'use client'

import { memo, useEffect, useMemo, useState } from 'react'
import { ArrowRight, CalendarClock, CalendarDays, CheckCircle2, CircleX, Copy, Check, Handshake, Percent, RefreshCw, Sparkles } from 'lucide-react'
import { toIsoDate } from '@/lib/agenda'
import {
  PERIODS,
  addDays,
  buildSummary,
  changePct,
  completionRate,
  countAppointments,
  filterByPeriod,
  groupByBroker,
  percent,
  periodRange,
  previousRange,
  timeSeries,
  type Counts,
  type Period,
  type Range,
} from '@/lib/stats'
import { STATUSES, type Appointment, type SessionUser, type Status } from '@/lib/types'
import { useAgenda } from '@/lib/use-agenda'
import { canSeeTeamDashboard } from '@/lib/permissions'
import { BrokerBars } from './broker-bars'
import { PieChart, PieLegend, type Slice } from './pie-chart'
import { SiteHeader } from './site-header'
import { TrendChart } from './trend-chart'
import { STATUS_COLOR, capitalizeFirst, initials } from './ui-bits'

const STATUS_LABEL: Record<Status, string> = {
  Agendada: 'Agendados',
  Realizada: 'Realizados',
  Cancelada: 'Cancelados',
  Reagendada: 'Reagendados',
}

const statusSlices = (by: Record<Status, number>): Slice[] =>
  STATUSES.map((st) => ({ label: STATUS_LABEL[st], value: by[st], color: STATUS_COLOR[st] }))

const brDate = (iso: string) => iso.split('-').reverse().join('/')

/** Setinha de variação contra o período anterior. `goodWhenUp=false` inverte as cores (ex.: cancelados). */
function Delta({ pct, goodWhenUp = true }: { pct: number | null; goodWhenUp?: boolean }) {
  if (pct === null) return null
  if (pct === 0) return <span className="ml-1.5 text-[10px] font-semibold text-[#9aa1aa]">= igual</span>
  const good = pct > 0 === goodWhenUp
  return (
    <span className={`ml-1.5 text-[10px] font-semibold ${good ? 'text-[#397557]' : 'text-[#a94a31]'}`} title="Em relação ao período anterior">
      {pct > 0 ? '↑' : '↓'} {Math.abs(pct)}%
    </span>
  )
}

function Kpi({ icon, tone, label, value, hint, delta }: { icon: React.ReactNode; tone: string; label: string; value: number | string; hint?: string; delta?: React.ReactNode }) {
  return (
    <div className="flex min-w-0 items-center gap-3 px-4 py-4 sm:px-5">
      <span className={`flex size-9 shrink-0 items-center justify-center rounded-full ${tone}`}>{icon}</span>
      <div className="min-w-0">
        <p className="truncate text-[11px] font-medium text-[#858b87]">{label}</p>
        <p className="mt-0.5 flex items-baseline text-[21px] font-bold leading-none tracking-[-0.5px] text-[#1c2d3d]">{value}{delta}</p>
        {hint && <p className="mt-1 truncate text-[10px] text-[#9aa1aa]">{hint}</p>}
      </div>
    </div>
  )
}

function Card({ title, subtitle, children, className = '' }: { title: string; subtitle?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-[14px] border border-[#e4e4df] bg-white p-5 ${className}`}>
      <h3 className="text-[13px] font-bold text-[#2b3c4e]">{title}</h3>
      {subtitle && <p className="mt-1 text-[10px] leading-relaxed text-[#9aa1aa]">{subtitle}</p>}
      <div className="mt-5">{children}</div>
    </section>
  )
}

function PieBlock({ slices, label, size = 150, compact }: { slices: Slice[]; label: string; size?: number; compact?: boolean }) {
  const [active, setActive] = useState<string | null>(null)
  const total = slices.reduce((sum, s) => sum + s.value, 0)
  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row">
      <PieChart slices={slices} size={size} label={total ? label : `${label}: sem dados no período`} active={active} onActive={setActive} />
      {total ? <PieLegend slices={slices} compact={compact} active={active} onActive={setActive} /> : <p className="text-[12px] text-[#9aa1aa]">Sem dados neste período.</p>}
    </div>
  )
}

const BrokerCard = memo(function BrokerCard({ name, list, highlighted }: { name: string; list: Appointment[]; highlighted: boolean }) {
  const c: Counts = useMemo(() => countAppointments(list), [list])
  return (
    <section className={`rounded-[14px] border bg-white p-5 transition ${highlighted ? 'border-[#9cc3b2] ring-2 ring-[#c9ddd4]' : 'border-[#e4e4df]'}`} aria-label={`Resultados de ${name}`}>
      <div className="mb-4 flex items-center gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#e8eff2] text-[11px] font-bold text-[#315b71]">{initials(name)}</span>
        <div className="min-w-0">
          <h4 className="truncate text-[13px] font-bold text-[#293b4d]">{name}</h4>
          <p className="mt-0.5 text-[10px] text-[#9aa1aa]">{c.total} {c.total === 1 ? 'agendamento' : 'agendamentos'} no período</p>
        </div>
      </div>
      <PieBlock slices={statusSlices(c.byStatus)} label={`Situação dos agendamentos de ${name}`} size={104} compact />
      <div className="mt-4 grid grid-cols-3 divide-x divide-[#eef0ee] rounded-xl bg-[#f7f8f6] py-3 text-center">
        <div><p className="text-[18px] font-bold leading-none text-[#397557]">{c.byStatus.Realizada}</p><p className="mt-1.5 text-[10px] text-[#838c97]">Realizados</p></div>
        <div><p className="text-[18px] font-bold leading-none text-[#a94a31]">{c.byStatus.Cancelada}</p><p className="mt-1.5 text-[10px] text-[#838c97]">Cancelados</p></div>
        <div><p className="text-[18px] font-bold leading-none text-[#173b55]">{c.closingsDone}</p><p className="mt-1.5 text-[10px] text-[#838c97]">Fechamentos</p></div>
      </div>
    </section>
  )
})

const dateInput = 'h-8 rounded-lg border border-[#e4e4df] bg-white px-2 text-[11px] text-[#465564] outline-none focus:border-[#76998a]'

export function StatsDashboard({ user }: { user: SessionUser }) {
  const { data, loadError, sync, syncedAt, refresh, retry } = useAgenda()
  const [today, setToday] = useState('')
  const [period, setPeriod] = useState<Period>('month')
  const [custom, setCustom] = useState<Range>({ from: '', to: '' })
  const [focusBroker, setFocusBroker] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    const now = toIsoDate(new Date())
    setToday(now)
    setCustom({ from: addDays(now, -29), to: now })
  }, [])

  // Administrador, gerente e coordenador veem a equipe toda; corretor vê só os próprios números.
  const teamView = canSeeTeamDashboard(user.role)

  const range = useMemo(() => (today ? periodRange(period, today, custom) : null), [period, today, custom])
  const prevRange = useMemo(() => previousRange(period === 'custom' && !range ? '30d' : period, range), [period, range])

  const scoped = useMemo(() => (data ? (teamView ? data.appointments : data.appointments.filter((a) => a.broker === user.corretor)) : []), [data, teamView, user.corretor])
  const list = useMemo(() => filterByPeriod(scoped, range), [scoped, range])
  const previous = useMemo(() => (prevRange ? filterByPeriod(scoped, prevRange) : null), [scoped, prevRange])
  const group = useMemo(() => countAppointments(list), [list])
  const prevGroup = useMemo(() => (previous ? countAppointments(previous) : null), [previous])
  const perBroker = useMemo(() => (teamView ? groupByBroker(list) : null), [list, teamView])
  const series = useMemo(() => timeSeries(list, range), [list, range])

  // Corretores cadastrados na planilha + qualquer nome que apareça só no histórico.
  const brokers = useMemo(() => {
    if (!data || !teamView) return []
    const names = new Set(data.brokers)
    data.appointments.forEach((a) => names.add(a.broker))
    return Array.from(names)
  }, [data, teamView])

  const rows = useMemo(() => brokers.map((name) => ({ name, counts: countAppointments(perBroker?.get(name) ?? []) })), [brokers, perBroker])
  const summary = useMemo(() => (today ? buildSummary({ list, previous, perBroker, today }) : []), [list, previous, perBroker, today])

  useEffect(() => {
    if (focusBroker && !brokers.includes(focusBroker)) setFocusBroker(null)
  }, [brokers, focusBroker])

  const ready = Boolean(data && today)
  const periodLabel = !range
    ? 'Todo o período'
    : period === '30d'
      ? 'Últimos 30 dias'
      : period === 'week'
        ? `Semana de ${brDate(range.from).slice(0, 5)} a ${brDate(range.to).slice(0, 5)}`
        : period === 'custom'
          ? `${brDate(range.from)} a ${brDate(range.to)}`
          : capitalizeFirst(new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(new Date(`${range.from}T12:00:00`)))

  const customInvalid = period === 'custom' && Boolean(custom.from && custom.to && custom.from > custom.to)
  const rate = completionRate(group)
  const d = (cur: number, prev?: number) => (prevGroup && prev !== undefined ? changePct(cur, prev) : null)

  async function copySummary() {
    const text = [`*Resumo SEALS · ${periodLabel}*`, ...summary.map((l) => `• ${l}`)].join('\n')
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  const shownBrokers = focusBroker ? brokers.filter((b) => b === focusBroker) : brokers

  return (
    <div className="min-h-screen bg-[#f3f2ee] text-[#202b3b]">
      <SiteHeader current="dashboard" user={user} sync={sync} syncedAt={syncedAt} onRefresh={() => refresh(false)} />

      <main className="mx-auto max-w-[1380px] px-4 py-6 pb-24 md:px-8 md:py-9 md:pb-9">
        <div className="mb-8 flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
          <div>
            <h1 className="text-[28px] font-bold tracking-[-1px] text-[#1c2d3d] md:text-[32px]">Dashboard</h1>
            <p className="mt-1 text-[13px] text-[#7d847f]">{teamView ? 'Resultado dos agendamentos da equipe e de cada corretor.' : 'Seus agendamentos e fechamentos.'}</p>
          </div>
          <div className="flex flex-col items-start gap-2 lg:items-end">
            <div role="group" aria-label="Período" className="flex flex-wrap gap-1.5 rounded-xl border border-[#e4e4df] bg-[#fcfcfa] p-1">
              {PERIODS.map((p) => (
                <button key={p.id} onClick={() => setPeriod(p.id)} aria-pressed={period === p.id} className={`h-8 rounded-lg px-3 text-[11px] font-semibold transition ${period === p.id ? 'bg-[#173b55] text-white' : 'text-[#6f7c88] hover:bg-[#f1f2ef]'}`}>
                  {p.label}
                </button>
              ))}
            </div>
            {period === 'custom' && (
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#6f7c88]">
                <label className="flex items-center gap-1.5">De <input type="date" value={custom.from} max={custom.to || undefined} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} className={dateInput} /></label>
                <label className="flex items-center gap-1.5">até <input type="date" value={custom.to} min={custom.from || undefined} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} className={dateInput} /></label>
                {customInvalid && <span className="font-semibold text-[#a94a31]">A data inicial passa da final.</span>}
              </div>
            )}
          </div>
        </div>

        {loadError && !data ? (
          <div className="flex min-h-[280px] flex-col items-center justify-center rounded-2xl border border-[#e9ebef] bg-white px-6 text-center">
            <span className="mb-3 flex size-11 items-center justify-center rounded-full bg-[#fdf3f0] text-[#c0725b]"><RefreshCw size={19} /></span>
            <p className="text-[13px] font-semibold text-[#48596a]">{loadError.code === 'NOT_CONFIGURED' ? 'Conecte a planilha para começar' : 'Não foi possível abrir o dashboard'}</p>
            <p className="mt-1 max-w-[460px] text-[11px] leading-relaxed text-[#9aa1aa]">{loadError.message}</p>
            <button onClick={retry} className="mt-4 text-[11px] font-semibold text-[#477c68] hover:underline">Tentar novamente <ArrowRight className="ml-1 inline" size={12} /></button>
          </div>
        ) : !ready ? (
          <div aria-busy="true" aria-label="Carregando dashboard" className="space-y-5">
            <div className="h-[84px] animate-pulse rounded-xl border border-[#e4e4df] bg-[#fcfcfa]" />
            <div className="grid gap-5 lg:grid-cols-2"><div className="h-[250px] animate-pulse rounded-[14px] border border-[#e4e4df] bg-white" /><div className="h-[250px] animate-pulse rounded-[14px] border border-[#e4e4df] bg-white" /></div>
          </div>
        ) : (
          <>
            <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#8a959f]">{teamView ? 'Equipe' : 'Você'} · {periodLabel}</p>
            <div className="mb-5 grid grid-cols-2 divide-[#e8e8e2] overflow-hidden rounded-xl border border-[#e4e4df] bg-[#fcfcfa] sm:grid-cols-3 lg:grid-cols-6 lg:divide-x [&>*]:border-b [&>*]:border-[#e8e8e2] lg:[&>*]:border-b-0">
              <Kpi icon={<CalendarDays size={17} />} tone="bg-[#edf3f5] text-[#315b71]" label="Agendamentos" value={group.total} hint={`${group.byStatus.Agendada} ainda agendados`} delta={<Delta pct={d(group.total, prevGroup?.total)} />} />
              <Kpi icon={<CheckCircle2 size={17} />} tone="bg-[#edf5ef] text-[#4a8a6c]" label="Realizados" value={group.byStatus.Realizada} hint={`${percent(group.byStatus.Realizada, group.total)}% do total`} delta={<Delta pct={d(group.byStatus.Realizada, prevGroup?.byStatus.Realizada)} />} />
              <Kpi icon={<CircleX size={17} />} tone="bg-[#fdf0ec] text-[#c0553a]" label="Cancelados" value={group.byStatus.Cancelada} hint={`${percent(group.byStatus.Cancelada, group.total)}% do total`} delta={<Delta pct={d(group.byStatus.Cancelada, prevGroup?.byStatus.Cancelada)} goodWhenUp={false} />} />
              <Kpi icon={<CalendarClock size={17} />} tone="bg-[#fbf3e1] text-[#9a7a2c]" label="Reagendados" value={group.byStatus.Reagendada} hint={`${percent(group.byStatus.Reagendada, group.total)}% do total`} delta={<Delta pct={d(group.byStatus.Reagendada, prevGroup?.byStatus.Reagendada)} goodWhenUp={false} />} />
              <Kpi icon={<Handshake size={17} />} tone="bg-[#e9f1ee] text-[#2f7a62]" label="Fechamentos" value={group.closingsDone} hint={`de ${group.closingsTotal} marcados`} delta={<Delta pct={d(group.closingsDone, prevGroup?.closingsDone)} />} />
              <Kpi icon={<Percent size={17} />} tone="bg-[#eef0f6] text-[#4b5a8a]" label="Taxa de realização" value={rate === null ? '–' : `${rate}%`} hint="realizadas ÷ já resolvidas" />
            </div>

            <section className="mb-5 rounded-[14px] border border-[#e4e4df] bg-white p-5" aria-label="Resumo do período">
              <div className="mb-3 flex items-center justify-between gap-3">
                <h3 className="flex items-center gap-2 text-[13px] font-bold text-[#2b3c4e]"><Sparkles size={15} className="text-[#3e806c]" /> Resumo do período</h3>
                <button onClick={copySummary} className="flex h-8 items-center gap-1.5 rounded-lg border border-[#e4e4df] px-3 text-[11px] font-semibold text-[#5d6e7d] transition hover:bg-[#f7f8f6]">
                  {copied ? <><Check size={13} className="text-[#3e806c]" /> Copiado</> : <><Copy size={13} /> Copiar para WhatsApp</>}
                </button>
              </div>
              <ul className="space-y-1.5 text-[12px] leading-relaxed text-[#4b5b6a]">
                {summary.map((line) => (
                  <li key={line} className="flex gap-2"><span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-[#9cc3b2]" aria-hidden />{line}</li>
                ))}
              </ul>
            </section>

            <div className="mb-5 grid gap-5 lg:grid-cols-2">
              <Card title="Situação dos agendamentos" subtitle={teamView ? 'Todos os agendamentos do período, por situação.' : 'Seus agendamentos do período, por situação.'}>
                <PieBlock slices={statusSlices(group.byStatus)} label={teamView ? 'Situação dos agendamentos da equipe' : 'Situação dos seus agendamentos'} />
              </Card>
              <Card title="Fechamentos" subtitle="Só os agendamentos marcados como fechamento, por situação.">
                <PieBlock slices={statusSlices(group.closingsByStatus)} label={teamView ? 'Situação dos fechamentos da equipe' : 'Situação dos seus fechamentos'} />
              </Card>
            </div>

            <div className={`mb-9 grid gap-5 ${teamView ? 'lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]' : ''}`}>
              <Card title="Evolução no período" subtitle="Agendamentos por data da visita, empilhados por situação.">
                <TrendChart buckets={series} label={teamView ? 'Agendamentos da equipe ao longo do período' : 'Seus agendamentos ao longo do período'} />
              </Card>
              {teamView && (
                <Card title="Ranking por corretor" subtitle="Escolha a métrica. Clique num corretor para ver só o cartão dele.">
                  {rows.length ? <BrokerBars rows={rows} selected={focusBroker} onSelect={setFocusBroker} /> : <p className="text-[12px] text-[#9aa1aa]">Nenhum corretor cadastrado na planilha.</p>}
                </Card>
              )}
            </div>

            {teamView && (
              <>
                <div className="mb-3 flex items-center justify-between gap-3">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#8a959f]">Por corretor · {periodLabel}</p>
                  {focusBroker && <button onClick={() => setFocusBroker(null)} className="text-[11px] font-semibold text-[#477c68] hover:underline">Mostrar todos</button>}
                </div>
                {shownBrokers.length ? (
                  <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
                    {shownBrokers.map((name) => (
                      <BrokerCard key={name} name={name} list={perBroker?.get(name) ?? EMPTY} highlighted={name === focusBroker} />
                    ))}
                  </div>
                ) : (
                  <p className="rounded-xl border border-[#e4e4df] bg-white p-6 text-center text-[12px] text-[#9aa1aa]">Nenhum corretor cadastrado na planilha.</p>
                )}
              </>
            )}

            <p className="mt-8 max-w-[760px] text-[11px] leading-relaxed text-[#9aa1aa]">
              O período considera a <strong className="font-semibold text-[#7d847f]">data da visita</strong>. “Fechamentos” são visitas marcadas como fechamento com situação “Realizada”.
              Quando uma visita é reagendada, a original conta como “Reagendada” e a nova data entra como um novo agendamento.
              A comparação “↑/↓” é com o período anterior de mesmo tamanho (nos meses, com o mês anterior).
            </p>
          </>
        )}
      </main>
    </div>
  )
}

const EMPTY: Appointment[] = []
