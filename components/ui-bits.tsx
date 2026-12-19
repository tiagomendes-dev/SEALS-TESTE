import { AlertTriangle, CheckCircle2, X } from 'lucide-react'
import type { Appointment, Status, Tri } from '@/lib/types'

export const inputClass =
  'h-12 w-full rounded-xl border border-[#e7e9ed] bg-white px-4 text-base text-[#202b3b] outline-none transition placeholder:text-[#a4a9b2] focus:border-[#244c69] focus:ring-4 focus:ring-[#244c69]/[0.08] disabled:cursor-not-allowed disabled:bg-[#f7f8f9] disabled:text-[#9aa1aa] sm:text-sm'

export const textareaClass =
  'w-full resize-y rounded-xl border border-[#e7e9ed] bg-white px-4 py-3 text-base leading-relaxed text-[#202b3b] outline-none transition placeholder:text-[#a4a9b2] focus:border-[#244c69] focus:ring-4 focus:ring-[#244c69]/[0.08] sm:text-sm'

export const labelClass = 'mb-2 block text-[12px] font-semibold tracking-[0.01em] text-[#4f5d6d]'

export const primaryButton =
  'flex h-11 items-center justify-center gap-2 rounded-xl bg-[#173b55] px-5 text-[12px] font-semibold text-white transition hover:bg-[#214d69] disabled:cursor-not-allowed disabled:opacity-60'

export function Field({
  label,
  htmlFor,
  children,
  className = '',
}: {
  label: string
  htmlFor?: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className={labelClass}>
        {label}
      </label>
      {children}
    </div>
  )
}

export function Notice({
  tone,
  children,
  className = '',
}: {
  tone: 'success' | 'error' | 'warning'
  children: React.ReactNode
  className?: string
}) {
  const styles = {
    success: 'border-[#dceee2] bg-[#f1f8f3] text-[#42795d]',
    error: 'border-[#f0d3ca] bg-[#fdf3f0] text-[#a94a31]',
    warning: 'border-[#efe1c3] bg-[#fdf8ec] text-[#8a6a22]',
  }[tone]
  const Icon = tone === 'success' ? CheckCircle2 : AlertTriangle
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-[12px] font-medium leading-relaxed ${styles} ${className}`}
    >
      <Icon size={16} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}

export type Toast = { id: number; tone: 'success' | 'error'; message: string }

/** Avisos flutuantes: ficam fixos na tela e não empurram o conteúdo da página. */
export function ToastStack({ toasts, onDismiss, position = 'top' }: { toasts: Toast[]; onDismiss: (id: number) => void; position?: 'top' | 'bottom' }) {
  return (
    <div className={`pointer-events-none fixed inset-x-0 z-50 flex gap-2 px-4 sm:inset-x-auto sm:right-6 sm:items-end sm:px-0 ${position === 'top' ? 'top-[76px] flex-col items-center' : 'bottom-[calc(4.5rem+env(safe-area-inset-bottom))] flex-col-reverse items-center sm:bottom-6'}`}>
      {toasts.map((t) => {
        const error = t.tone === 'error'
        const Icon = error ? AlertTriangle : CheckCircle2
        return (
          <div
            key={t.id}
            role={error ? 'alert' : 'status'}
            className={`toast-in pointer-events-auto flex w-full max-w-[400px] items-start gap-3 rounded-xl border px-4 py-3 text-[12px] font-medium leading-relaxed shadow-[0_10px_30px_rgba(23,43,59,0.16)] ${error ? 'border-[#f0d3ca] bg-[#fdf3f0] text-[#a94a31]' : 'border-[#cfe6d8] bg-[#f1f8f3] text-[#2f6b4f]'}`}
          >
            <Icon size={16} className="mt-0.5 shrink-0" />
            <p className="min-w-0 flex-1">{t.message}</p>
            <button onClick={() => onDismiss(t.id)} aria-label="Fechar aviso" className="-mr-1 shrink-0 rounded-md p-0.5 opacity-60 transition hover:opacity-100"><X size={14} /></button>
          </div>
        )
      })}
    </div>
  )
}

export function Spinner({ className = '' }: { className?: string }) {
  return <span className={`inline-block size-4 animate-spin rounded-full border-2 border-current border-t-transparent ${className}`} aria-hidden />
}

export function initials(name: string) {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()
}

export function formatPhone(value: string) {
  const d = value.replace(/\D/g, '').slice(0, 11)
  if (d.length <= 2) return d
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
}

export function capitalizeFirst(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

export function formatDay(date: string) {
  return capitalizeFirst(
    new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(`${date}T12:00:00`)),
  )
}

export function formatShort(date: string) {
  return new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short' }).format(new Date(`${date}T12:00:00`)).replace('.', '')
}

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
export const formatMoney = (n: number) => brl.format(n)

/** Campo de dinheiro: o usuário digita só números e o campo formata em R$. */
export function MoneyInput({
  id,
  value,
  onChange,
  placeholder = 'R$ 0,00',
}: {
  id: string
  value: number | null
  onChange: (value: number | null) => void
  placeholder?: string
}) {
  return (
    <input
      id={id}
      inputMode="numeric"
      value={value === null ? '' : formatMoney(value)}
      placeholder={placeholder}
      onChange={(e) => {
        const digits = e.target.value.replace(/\D/g, '').slice(0, 11)
        onChange(digits ? Number(digits) / 100 : null)
      }}
      className={inputClass}
    />
  )
}

/** Sim / Não / não informado. */
export function TriSelect({ id, value, onChange }: { id: string; value: Tri; onChange: (value: Tri) => void }) {
  return (
    <select id={id} value={value} onChange={(e) => onChange(e.target.value as Tri)} className={inputClass}>
      <option value="">Não informado</option>
      <option value="Sim">Sim</option>
      <option value="Não">Não</option>
    </select>
  )
}

export function formatBirth(date: string) {
  const [y, m, d] = date.split('-')
  return `${d}/${m}/${y}`
}

export function ageFrom(date: string) {
  const b = new Date(`${date}T12:00:00`)
  const now = new Date()
  let age = now.getFullYear() - b.getFullYear()
  if (now.getMonth() < b.getMonth() || (now.getMonth() === b.getMonth() && now.getDate() < b.getDate())) age -= 1
  return age
}

/** Resumo do perfil em etiquetas curtas, só com o que foi preenchido. */
export function profileTags(a: Appointment) {
  const tags: string[] = []
  if (a.birthDate) tags.push(`Nasc. ${formatBirth(a.birthDate)} (${ageFrom(a.birthDate)} anos)`)
  if (a.married) tags.push(a.married === 'Sim' ? 'Casado(a)' : 'Solteiro(a)')
  if (a.firstProperty) tags.push(a.firstProperty === 'Sim' ? 'Primeiro imóvel' : 'Já teve imóvel')
  if (a.clt3) tags.push(a.clt3 === 'Sim' ? '+3 anos de CLT' : 'Menos de 3 anos de CLT')
  if (a.dependents) tags.push(a.dependents === 'Sim' ? 'Com dependentes' : 'Sem dependentes')
  if (a.composeIncome) tags.push(a.composeIncome === 'Sim' ? 'Vai compor renda' : 'Renda individual')
  if (a.totalIncome !== null) tags.push(`Renda ${formatMoney(a.totalIncome)}`)
  if (a.downPayment !== null) tags.push(`Entrada ${formatMoney(a.downPayment)}`)
  return tags
}

/** Cores por situação, usadas nas etiquetas da agenda e nos gráficos do dashboard. */
export const STATUS_COLOR: Record<Status, string> = {
  Agendada: '#547c99',
  Realizada: '#55a17e',
  Cancelada: '#d9805f',
  Reagendada: '#d4a24c',
}

export const STATUS_PILL: Record<Status, string> = {
  Agendada: 'border-[#d9e5ec] bg-[#eef3f6] text-[#315b71]',
  Realizada: 'border-[#d3e8db] bg-[#edf6f0] text-[#397557]',
  Cancelada: 'border-[#f0d3ca] bg-[#fdf0ec] text-[#a94a31]',
  Reagendada: 'border-[#efe1c3] bg-[#fbf3e1] text-[#8a6a22]',
}
