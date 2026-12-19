import { STATUSES, type Appointment, type Status } from './types'
import { toIsoDate } from './agenda'

export type Counts = {
  total: number
  byStatus: Record<Status, number>
  /** Fechamentos realizados (visita marcada como fechamento e com situação "Realizada"). */
  closingsDone: number
  /** Todas as visitas marcadas como fechamento, em qualquer situação. */
  closingsTotal: number
  closingsByStatus: Record<Status, number>
}

const zero = (): Record<Status, number> => ({ Agendada: 0, Realizada: 0, Cancelada: 0, Reagendada: 0 })

export function countAppointments(list: Appointment[]): Counts {
  const byStatus = zero()
  const closingsByStatus = zero()
  for (const a of list) {
    byStatus[a.status] += 1
    if (a.closing) closingsByStatus[a.status] += 1
  }
  return {
    total: list.length,
    byStatus,
    closingsDone: closingsByStatus.Realizada,
    closingsTotal: STATUSES.reduce((sum, st) => sum + closingsByStatus[st], 0),
    closingsByStatus,
  }
}

/** Agrupa as visitas por corretor numa única passada (antes era um filter por corretor). */
export function groupByBroker(list: Appointment[]) {
  const map = new Map<string, Appointment[]>()
  for (const a of list) {
    const bucket = map.get(a.broker)
    if (bucket) bucket.push(a)
    else map.set(a.broker, [a])
  }
  return map
}

// ───────── Períodos ─────────
export type Period = 'week' | 'month' | 'lastMonth' | '30d' | 'all' | 'custom'
export type Range = { from: string; to: string }

export const PERIODS: { id: Period; label: string }[] = [
  { id: 'week', label: 'Esta semana' },
  { id: 'month', label: 'Este mês' },
  { id: 'lastMonth', label: 'Mês passado' },
  { id: '30d', label: 'Últimos 30 dias' },
  { id: 'all', label: 'Todo o período' },
  { id: 'custom', label: 'Personalizado' },
]

const noon = (iso: string) => new Date(`${iso}T12:00:00`)
export const addDays = (iso: string, n: number) => {
  const d = noon(iso)
  d.setDate(d.getDate() + n)
  return toIsoDate(d)
}
const daysBetween = (a: string, b: string) => Math.round((noon(b).getTime() - noon(a).getTime()) / 86_400_000)
const mondayOf = (iso: string) => addDays(iso, -((noon(iso).getDay() + 6) % 7))

/** Intervalo de datas (yyyy-MM-dd, inclusivo) do período, ou null para "todo o período". */
export function periodRange(period: Period, today: string, custom?: Range | null): Range | null {
  if (period === 'all') return null
  if (period === 'custom') {
    if (custom && custom.from && custom.to && custom.from <= custom.to) return custom
    period = '30d' // datas incompletas/invertidas: usa os últimos 30 dias até o usuário completar
  }
  if (period === '30d') return { from: addDays(today, -29), to: today }
  if (period === 'week') {
    const from = mondayOf(today)
    return { from, to: addDays(from, 6) }
  }
  const base = noon(today)
  const offset = period === 'lastMonth' ? -1 : 0
  const first = new Date(base.getFullYear(), base.getMonth() + offset, 1, 12)
  const last = new Date(base.getFullYear(), base.getMonth() + offset + 1, 0, 12)
  return { from: toIsoDate(first), to: toIsoDate(last) }
}

/** Período imediatamente anterior, para comparar ("vs. período anterior"). Meses comparam com o mês anterior inteiro. */
export function previousRange(period: Period, range: Range | null): Range | null {
  if (!range) return null
  if (period === 'month' || period === 'lastMonth') {
    const first = noon(range.from)
    const prevFirst = new Date(first.getFullYear(), first.getMonth() - 1, 1, 12)
    const prevLast = new Date(first.getFullYear(), first.getMonth(), 0, 12)
    return { from: toIsoDate(prevFirst), to: toIsoDate(prevLast) }
  }
  const n = daysBetween(range.from, range.to) + 1
  return { from: addDays(range.from, -n), to: addDays(range.from, -1) }
}

export function filterByPeriod(list: Appointment[], range: Range | null) {
  return range ? list.filter((a) => a.date >= range.from && a.date <= range.to) : list
}

export function percent(value: number, total: number) {
  return total ? Math.round((value / total) * 100) : 0
}

/** Variação percentual; null quando não há base de comparação. */
export function changePct(current: number, previous: number) {
  if (!previous) return null
  return Math.round(((current - previous) / previous) * 100)
}

/** Realizadas ÷ visitas já resolvidas (realizadas + canceladas + reagendadas). Ainda agendadas não entram. */
export function completionRate(c: Counts) {
  const resolved = c.byStatus.Realizada + c.byStatus.Cancelada + c.byStatus.Reagendada
  return resolved ? Math.round((c.byStatus.Realizada / resolved) * 100) : null
}

// ───────── Série no tempo ─────────
export type Bucket = { key: string; label: string; title: string; byStatus: Record<Status, number>; total: number }

const WEEKDAY = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

/** Agrupa por dia (até 45 dias), semana (até ~6 meses) ou mês. Dias sem visita aparecem com barra vazia. */
export function timeSeries(list: Appointment[], range: Range | null): Bucket[] {
  let from = range?.from
  let to = range?.to
  if (!from || !to) {
    if (!list.length) return []
    from = list.reduce((m, a) => (a.date < m ? a.date : m), list[0].date)
    to = list.reduce((m, a) => (a.date > m ? a.date : m), list[0].date)
  }
  const span = daysBetween(from, to) + 1
  const mode: 'day' | 'week' | 'month' = span <= 45 ? 'day' : span <= 200 ? 'week' : 'month'

  const keyOf = (iso: string) => (mode === 'day' ? iso : mode === 'week' ? mondayOf(iso) : iso.slice(0, 7))
  const buckets: Bucket[] = []
  const index = new Map<string, Bucket>()
  const push = (key: string) => {
    let label: string
    let title: string
    if (mode === 'day') {
      label = ddmm(key)
      title = `${WEEKDAY[noon(key).getDay()]}, ${ddmm(key)}`
    } else if (mode === 'week') {
      label = ddmm(key)
      title = `Semana de ${ddmm(key)} a ${ddmm(addDays(key, 6))}`
    } else {
      label = `${MONTHS[Number(key.slice(5, 7)) - 1]}/${key.slice(2, 4)}`
      title = `${MONTHS[Number(key.slice(5, 7)) - 1]} de ${key.slice(0, 4)}`
    }
    const b: Bucket = { key, label, title, byStatus: zero(), total: 0 }
    buckets.push(b)
    index.set(key, b)
  }

  if (mode === 'day') for (let d = from; d <= to; d = addDays(d, 1)) push(d)
  else if (mode === 'week') for (let d = mondayOf(from); d <= to; d = addDays(d, 7)) push(d)
  else {
    const end = to.slice(0, 7)
    let y = Number(from.slice(0, 4))
    let m = Number(from.slice(5, 7))
    for (;;) {
      const key = `${y}-${String(m).padStart(2, '0')}`
      push(key)
      if (key >= end) break
      m += 1
      if (m > 12) {
        m = 1
        y += 1
      }
    }
  }

  for (const a of list) {
    const b = index.get(keyOf(a.date))
    if (!b) continue
    b.byStatus[a.status] += 1
    b.total += 1
  }
  return buckets
}

// ───────── Resumo em texto ─────────
const arrow = (pct: number) => (pct > 0 ? `↑ ${pct}%` : pct < 0 ? `↓ ${Math.abs(pct)}%` : 'igual')

/** Frases do resumo do período (mostradas no dashboard e copiáveis para WhatsApp). */
export function buildSummary(args: {
  list: Appointment[]
  previous: Appointment[] | null
  perBroker: Map<string, Appointment[]> | null // null para visão individual
  today: string
}): string[] {
  const { list, previous, perBroker, today } = args
  const c = countAppointments(list)
  const lines: string[] = []

  if (!c.total) return ['Nenhum agendamento neste período.']

  lines.push(
    `${c.total} ${c.total === 1 ? 'agendamento' : 'agendamentos'}: ${c.byStatus.Realizada} realizados (${percent(c.byStatus.Realizada, c.total)}%), ${c.byStatus.Cancelada} cancelados, ${c.byStatus.Reagendada} reagendados e ${c.byStatus.Agendada} ainda agendados.`,
  )
  if (previous) {
    const p = countAppointments(previous)
    const parts: string[] = []
    const t = changePct(c.total, p.total)
    if (t !== null) parts.push(`agendamentos ${arrow(t)} (${p.total} → ${c.total})`)
    const r = changePct(c.byStatus.Realizada, p.byStatus.Realizada)
    if (r !== null) parts.push(`realizados ${arrow(r)}`)
    const f = changePct(c.closingsDone, p.closingsDone)
    if (f !== null) parts.push(`fechamentos ${arrow(f)}`)
    if (parts.length) lines.push(`Em relação ao período anterior: ${parts.join(', ')}.`)
  }
  if (c.closingsTotal) lines.push(`${c.closingsDone} ${c.closingsDone === 1 ? 'fechamento realizado' : 'fechamentos realizados'} de ${c.closingsTotal} marcados.`)

  if (perBroker && perBroker.size > 1) {
    const rows = Array.from(perBroker, ([name, l]) => ({ name, c: countAppointments(l) }))
    const best = (pick: (x: Counts) => number) => {
      const top = rows.reduce((m, r) => (pick(r.c) > pick(m.c) ? r : m), rows[0])
      return pick(top.c) > 0 ? top : null
    }
    const f = best((x) => x.closingsDone)
    if (f) lines.push(`Destaque em fechamentos: ${f.name} (${f.c.closingsDone}).`)
    const r = best((x) => x.byStatus.Realizada)
    if (r) lines.push(`Mais visitas realizadas: ${r.name} (${r.c.byStatus.Realizada}).`)
  }

  const overdue = list.filter((a) => a.status === 'Agendada' && a.date < today).length
  if (overdue) lines.push(`${overdue} ${overdue === 1 ? 'visita já passou e continua' : 'visitas já passaram e continuam'} como “Agendada” — falta atualizar a situação.`)
  return lines
}
