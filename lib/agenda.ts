import type { Appointment, Status } from './types'

/** Intervalo mínimo entre dois fechamentos, de qualquer corretor. Mantenha igual ao Code.gs. */
export const CLOSING_GAP_MIN = 60

/** Só visitas Agendadas ou Realizadas ocupam horário; Canceladas e Reagendadas liberam. */
export const isActiveStatus = (status: Status) => status === 'Agendada' || status === 'Realizada'

export function toMinutes(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

/**
 * Pré-checagem no navegador (só para avisar cedo). Quem decide de verdade é o
 * Apps Script, dentro de uma trava, então duas pessoas salvando juntas não furam a regra.
 * 10:00 e 11:00 convivem; 10:00 e 10:59 não.
 */
export function findClosingConflict(
  appointments: Appointment[],
  date: string,
  time: string,
  ignoreId?: string | null,
) {
  if (!date || !/^\d{2}:\d{2}$/.test(time)) return null
  const t = toMinutes(time)
  return (
    appointments.find(
      (a) => a.closing && isActiveStatus(a.status) && a.date === date && a.id !== ignoreId && Math.abs(toMinutes(a.time) - t) < CLOSING_GAP_MIN,
    ) ?? null
  )
}

export function nextFreeClosingSlot(
  appointments: Appointment[],
  date: string,
  time: string,
  ignoreId?: string | null,
) {
  for (let m = toMinutes(time) + 15; m < 24 * 60; m += 15) {
    const hhmm = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
    if (!findClosingConflict(appointments, date, hhmm, ignoreId)) return hhmm
  }
  return ''
}

export function toIsoDate(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
