'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, CalendarDays, House, UserRound, Users } from 'lucide-react'
import { ApiError } from '@/lib/api'
import { findClosingConflict, isActiveStatus, nextFreeClosingSlot, toIsoDate } from '@/lib/agenda'
import { VISIT_TYPES, type AgendaData, type Appointment, type AppointmentInput } from '@/lib/types'
import { Field, MoneyInput, Notice, Spinner, TriSelect, formatPhone, inputClass, primaryButton, textareaClass } from './ui-bits'

type Props = {
  data: AgendaData
  editing: Appointment | null
  defaultDate: string
  /** Corretor logado: só cadastra/edita para si mesmo. Vazio = administrador (escolhe qualquer um). */
  lockedBroker?: string
  onSubmit: (input: AppointmentInput, editingId: string | null) => Promise<void>
  onDelete?: (id: string) => Promise<void>
  onCancel: () => void
}

function initialState(editing: Appointment | null, defaultDate: string, lockedBroker = ''): AppointmentInput {
  return {
    cliente: editing?.client ?? '',
    telefone: editing?.phone ?? '',
    corretor: lockedBroker || (editing?.broker ?? ''),
    imovel: editing?.property ?? '',
    data: editing?.date ?? defaultDate,
    hora: editing?.time ?? '14:00',
    tipo: editing?.type ?? VISIT_TYPES[0],
    fechamento: editing?.closing ?? false,
    observacoes: editing?.notes ?? '',
    nascimento: editing?.birthDate ?? '',
    casado: editing?.married ?? '',
    primeiroImovel: editing?.firstProperty ?? '',
    clt3anos: editing?.clt3 ?? '',
    dependentes: editing?.dependents ?? '',
    comporRenda: editing?.composeIncome ?? '',
    rendaTotal: editing?.totalIncome ?? null,
    valorEntrada: editing?.downPayment ?? null,
  }
}

function SectionTitle({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="mb-5 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.12em] text-[#8a959f]">
      {icon} {children}
    </div>
  )
}

export function VisitForm({ data, editing, defaultDate, lockedBroker = '', onSubmit, onDelete, onCancel }: Props) {
  const [f, setF] = useState<AppointmentInput>(() => initialState(editing, defaultDate, lockedBroker))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const errorRef = useRef<HTMLDivElement>(null)
  const set = <K extends keyof AppointmentInput>(key: K, value: AppointmentInput[K]) => setF((s) => ({ ...s, [key]: value }))

  // Aviso imediato com os dados já carregados. A palavra final é sempre do servidor.
  const localConflict = useMemo(
    () => (f.fechamento && (!editing || isActiveStatus(editing.status)) ? findClosingConflict(data.appointments, f.data, f.hora, editing?.id) : null),
    [f.fechamento, f.data, f.hora, data.appointments, editing],
  )
  const suggestion = localConflict ? nextFreeClosingSlot(data.appointments, f.data, f.hora, editing?.id) : ''

  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [error])

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await onSubmit(f, editing?.id ?? null)
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError('INTERNAL', 'Algo deu errado. Tente novamente.'))
      setBusy(false)
    }
  }

  const today = toIsoDate(new Date())

  async function remove() {
    if (!editing || !onDelete || busy) return
    setBusy(true)
    setError(null)
    try {
      await onDelete(editing.id)
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError('INTERNAL', 'Não foi possível excluir. Tente novamente.'))
      setConfirmDelete(false)
      setBusy(false)
    }
  }

  return (
    <section className="mx-auto max-w-[850px]">
      <div className="mb-5 flex items-start gap-3 rounded-2xl border border-[#e7edf0] bg-white p-5">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#edf3f6] text-[#315b71]">
          <CalendarDays size={18} />
        </span>
        <div>
          <h2 className="text-[14px] font-bold text-[#2d4052]">{editing ? 'Editar visita' : 'Agendar uma visita'}</h2>
          <p className="mt-1 text-[11px] leading-relaxed text-[#8f98a2]">
            {editing
              ? 'Altere a data, o horário ou qualquer detalhe. A planilha é atualizada ao salvar.'
              : 'Digite os dados do cliente e marque o encontro. Ele aparece na agenda e na planilha assim que você salvar.'}
          </p>
        </div>
      </div>

      <form onSubmit={submit} className="rounded-2xl border border-[#e9ebef] bg-white p-5 md:p-7">
        <SectionTitle icon={<Users size={13} />}>Dados do cliente</SectionTitle>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nome do cliente" htmlFor="cliente">
            <input id="cliente" required value={f.cliente} onChange={(e) => set('cliente', e.target.value)} placeholder="Ex.: Fulano de Tal" autoComplete="off" className={inputClass} />
          </Field>
          <Field label="WhatsApp / telefone" htmlFor="telefone">
            <input id="telefone" required type="tel" inputMode="tel" value={f.telefone} onChange={(e) => set('telefone', formatPhone(e.target.value))} placeholder="(32) 99999-9999" className={inputClass} />
          </Field>
        </div>

        <div className="my-6 h-px bg-[#eef0f2]" />
        <SectionTitle icon={<House size={13} />}>Detalhes da visita</SectionTitle>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Corretor responsável" htmlFor="corretor">
            {lockedBroker ? (
              <input id="corretor" readOnly value={lockedBroker} aria-describedby="corretor-dica" className={`${inputClass} cursor-not-allowed bg-[#f7f8f9] text-[#6f7c88]`} />
            ) : (
              <select id="corretor" required value={f.corretor} onChange={(e) => set('corretor', e.target.value)} className={inputClass}>
                <option value="" disabled>
                  Selecione o corretor
                </option>
                {data.brokers.map((b) => (
                  <option key={b}>{b}</option>
                ))}
              </select>
            )}
            {lockedBroker && <p id="corretor-dica" className="mt-1.5 text-[10px] text-[#9aa1aa]">O agendamento ficará responsável a você.</p>}
          </Field>
          <Field label="Imóvel de interesse" htmlFor="imovel">
            <input id="imovel" required value={f.imovel} onChange={(e) => set('imovel', e.target.value)} placeholder="Ex.: Unique Alguma Coisa" className={inputClass} />
          </Field>
          <Field label="Data" htmlFor="data">
            <input id="data" required type="date" value={f.data} onChange={(e) => set('data', e.target.value)} className={inputClass} />
          </Field>
          <Field label="Horário" htmlFor="hora">
            <input id="hora" required type="time" value={f.hora} onChange={(e) => set('hora', e.target.value)} className={inputClass} />
          </Field>
          <Field label="Tipo de visita" htmlFor="tipo">
            <select id="tipo" value={f.tipo} onChange={(e) => set('tipo', e.target.value)} className={inputClass}>
              {VISIT_TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </Field>
          <Field label="Etapa comercial">
            <label className="flex h-12 cursor-pointer items-center gap-3 rounded-xl border border-[#e7e9ed] px-4 transition hover:border-[#8eb69f]">
              <input type="checkbox" checked={f.fechamento} onChange={(e) => set('fechamento', e.target.checked)} className="size-4 accent-[#4c8b6e]" />
              <span className="text-[12px] font-medium text-[#526171]">Fechamento</span>
            </label>
          </Field>
        </div>

        {f.fechamento && !localConflict && (
          <p className="mt-3 text-[11px] leading-relaxed text-[#8f98a2]">
            Fechamentos exigem 1 hora de intervalo entre si, valendo para todos os corretores.
          </p>
        )}
        {localConflict && (
          <Notice tone="warning" className="mt-4">
            Já existe um fechamento às <strong>{localConflict.time}</strong> neste dia ({localConflict.broker} · {localConflict.client}).
            Escolha outro horário.
            {suggestion && (
              <>
                {' '}
                <button type="button" onClick={() => set('hora', suggestion)} className="font-bold underline underline-offset-2">
                  Usar {suggestion}
                </button>
              </>
            )}
          </Notice>
        )}

        <div className="my-6 h-px bg-[#eef0f2]" />
        <SectionTitle icon={<UserRound size={13} />}>Perfil do cliente · opcional</SectionTitle>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Data de nascimento" htmlFor="nascimento">
            <input id="nascimento" type="date" max={today} value={f.nascimento} onChange={(e) => set('nascimento', e.target.value)} className={inputClass} />
          </Field>
          <Field label="É casado(a)?" htmlFor="casado">
            <TriSelect id="casado" value={f.casado} onChange={(v) => set('casado', v)} />
          </Field>
          <Field label="É o primeiro imóvel?" htmlFor="primeiroImovel">
            <TriSelect id="primeiroImovel" value={f.primeiroImovel} onChange={(v) => set('primeiroImovel', v)} />
          </Field>
          <Field label="Tem mais de 3 anos de CLT?" htmlFor="clt3anos">
            <TriSelect id="clt3anos" value={f.clt3anos} onChange={(v) => set('clt3anos', v)} />
          </Field>
          <Field label="Tem dependentes?" htmlFor="dependentes">
            <TriSelect id="dependentes" value={f.dependentes} onChange={(v) => set('dependentes', v)} />
          </Field>
          <Field label="Vai compor renda com outra pessoa?" htmlFor="comporRenda">
            <TriSelect id="comporRenda" value={f.comporRenda} onChange={(v) => set('comporRenda', v)} />
          </Field>
          <Field label="Renda total" htmlFor="rendaTotal">
            <MoneyInput id="rendaTotal" value={f.rendaTotal} onChange={(v) => set('rendaTotal', v)} />
          </Field>
          <Field label="Valor de entrada" htmlFor="valorEntrada">
            <MoneyInput id="valorEntrada" value={f.valorEntrada} onChange={(v) => set('valorEntrada', v)} />
          </Field>
        </div>

        <div className="mt-4">
          <Field label="Observações" htmlFor="observacoes">
            <textarea id="observacoes" rows={3} value={f.observacoes} onChange={(e) => set('observacoes', e.target.value)} placeholder="Alguma informação importante para o corretor?" className={textareaClass} />
          </Field>
        </div>

        {error && (
          <div ref={errorRef} className="mt-5">
            <Notice tone="error">
              {error.message}
              {error.code === 'CONFLICT' && error.suggestion && (
                <>
                  {' '}
                  <button
                    type="button"
                    onClick={() => {
                      set('hora', error.suggestion!)
                      setError(null)
                    }}
                    className="font-bold underline underline-offset-2"
                  >
                    Usar {error.suggestion}
                  </button>
                </>
              )}
            </Notice>
          </div>
        )}

        {confirmDelete && editing && (
          <Notice tone="error" className="mt-5">
            <p>Excluir esta visita de vez? Ela some da planilha e <strong>não entra mais nos números do dashboard</strong>. Se o cliente só desistiu, prefira marcar como “Cancelada” na agenda.</p>
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={() => setConfirmDelete(false)} disabled={busy} className="h-8 rounded-lg px-3 text-[11px] font-semibold text-[#78838f] hover:bg-white/70 disabled:opacity-60">Manter</button>
              <button type="button" onClick={remove} disabled={busy} className="flex h-8 items-center gap-1.5 rounded-lg bg-[#c0553a] px-3 text-[11px] font-semibold text-white transition hover:bg-[#a94a31] disabled:opacity-60">
                {busy && <Spinner className="size-3" />} Excluir definitivamente
              </button>
            </div>
          </Notice>
        )}

        <div className="mt-6 flex flex-col-reverse gap-2 border-t border-[#eef0f2] pt-5 sm:flex-row sm:items-center">
          {editing && onDelete && !confirmDelete && (
            <button type="button" onClick={() => setConfirmDelete(true)} disabled={busy} className="h-11 rounded-xl px-4 text-[12px] font-semibold text-[#b4553a] transition hover:bg-[#fdf3f0] disabled:opacity-60 sm:mr-auto">
              Excluir visita
            </button>
          )}
          <button type="button" onClick={onCancel} disabled={busy} className="h-11 rounded-xl px-5 text-[12px] font-semibold text-[#78838f] transition hover:bg-[#f6f7f8] disabled:opacity-60 sm:ml-auto">
            Cancelar
          </button>
          <button type="submit" disabled={busy} className={primaryButton}>
            {busy ? (
              <>
                <Spinner /> Salvando na planilha…
              </>
            ) : (
              <>
                {editing ? 'Salvar alterações' : 'Salvar agendamento'} <ArrowRight size={15} />
              </>
            )}
          </button>
        </div>
      </form>
    </section>
  )
}
