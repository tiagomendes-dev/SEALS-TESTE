'use client'

import { useState } from 'react'
import { Bird, Check, Eye, EyeOff, LockKeyhole } from 'lucide-react'
import { ApiError, changePassword } from '@/lib/api'
import { Notice, Spinner, inputClass, primaryButton } from './ui-bits'

export function ChangePasswordForm({ nome, first }: { nome: string; first: boolean }) {
  const [atual, setAtual] = useState('')
  const [nova, setNova] = useState('')
  const [confirma, setConfirma] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const rules = [
    { ok: nova.length >= 8, label: 'Pelo menos 8 caracteres' },
    { ok: nova.length > 0 && nova === confirma, label: 'As duas senhas são iguais' },
  ]

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await changePassword(nova, atual)
      window.location.href = '/'
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Não foi possível trocar a senha. Tente novamente.')
      setBusy(false)
    }
  }

  const type = show ? 'text' : 'password'

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f3f2ee] px-4 py-10 text-[#202b3b]">
      <div className="w-full max-w-[420px]">
        <div className="mb-7 flex flex-col items-center text-center">
          <span className="mb-4 flex size-14 items-center justify-center rounded-full bg-[#173b55] text-white shadow-[0_8px_24px_rgba(23,59,85,0.22)]"><Bird size={26} strokeWidth={2.2} /></span>
          <h1 className="text-[24px] font-bold tracking-[-0.8px] text-[#1c2d3d]">{first ? `Bem-vindo, ${nome.split(' ')[0]}!` : 'Alterar senha'}</h1>
          <p className="mt-1 max-w-[320px] text-[13px] text-[#7d847f]">{first ? 'Você entrou com a senha padrão. Crie agora uma senha só sua para continuar.' : 'Informe a senha atual e escolha uma nova.'}</p>
        </div>

        <form onSubmit={submit} className="rounded-2xl border border-[#e4e4df] bg-[#fcfcfa] p-6 shadow-[0_10px_30px_rgba(23,43,59,0.06)]">
          {!first && <Pass id="atual" label="Senha atual" value={atual} onChange={setAtual} type={type} autoComplete="current-password" />}
          <Pass id="nova" label="Nova senha" value={nova} onChange={setNova} type={type} autoComplete="new-password" autoFocus className={first ? '' : 'mt-4'} />
          <Pass id="confirma" label="Repita a nova senha" value={confirma} onChange={setConfirma} type={type} autoComplete="new-password" className="mt-4" />

          <button type="button" onClick={() => setShow((v) => !v)} className="mt-3 flex items-center gap-1.5 text-[11px] font-semibold text-[#477c68] hover:underline">
            {show ? <EyeOff size={13} /> : <Eye size={13} />} {show ? 'Ocultar senhas' : 'Mostrar senhas'}
          </button>

          <ul className="mt-4 space-y-1.5">
            {rules.map((r) => (
              <li key={r.label} className={`flex items-center gap-2 text-[11px] ${r.ok ? 'text-[#3e806c]' : 'text-[#9aa1aa]'}`}>
                <span className={`flex size-4 items-center justify-center rounded-full ${r.ok ? 'bg-[#e4f2ea]' : 'bg-[#f1f2f0]'}`}>{r.ok && <Check size={10} strokeWidth={3} />}</span>
                {r.label}
              </li>
            ))}
          </ul>

          {error && <Notice tone="error" className="mt-4">{error}</Notice>}

          <div className="mt-5 flex gap-2">
            {!first && <a href="/" className="flex h-11 items-center rounded-xl px-5 text-[12px] font-semibold text-[#78838f] hover:bg-[#f6f7f8]">Cancelar</a>}
            <button type="submit" disabled={busy || !rules.every((r) => r.ok) || (!first && !atual)} className={`${primaryButton} flex-1`}>
              {busy ? <><Spinner /> Salvando…</> : 'Salvar nova senha'}
            </button>
          </div>
        </form>
        <p className="mt-5 text-center text-[11px] text-[#9aa1aa]">Você continua conectado neste navegador por 30 dias.</p>
      </div>
    </div>
  )
}

function Pass({ id, label, value, onChange, type, autoComplete, autoFocus, className = '' }: { id: string; label: string; value: string; onChange: (v: string) => void; type: string; autoComplete: string; autoFocus?: boolean; className?: string }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-2 block text-[12px] font-semibold text-[#4f5d6d]">{label}</label>
      <div className="relative">
        <LockKeyhole size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#a4a9b2]" />
        <input id={id} type={type} autoComplete={autoComplete} autoFocus={autoFocus} required value={value} onChange={(e) => onChange(e.target.value)} className={`${inputClass} pl-11`} />
      </div>
    </div>
  )
}
