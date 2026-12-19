'use client'

import { useEffect, useState } from 'react'
import { Bird, Eye, EyeOff, LockKeyhole, UserRound } from 'lucide-react'
import { ApiError, login } from '@/lib/api'
import { Notice, Spinner, inputClass, primaryButton } from './ui-bits'

export function LoginForm() {
  const [usuario, setUsuario] = useState('')
  const [senha, setSenha] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  // Lembra só o usuário (nunca a senha) neste navegador.
  useEffect(() => {
    try { const saved = localStorage.getItem('seals:usuario')
      if (saved) setUsuario((cur) => cur || saved) } catch {}
  }, [])

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const r = await login(usuario, senha)
      try { localStorage.setItem('seals:usuario', usuario.trim().toLowerCase()) } catch {}
      window.location.href = r.mustChange ? '/trocar-senha' : '/'
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Não foi possível entrar. Tente novamente.')
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f3f2ee] px-4 py-10 text-[#202b3b]">
      <div className="w-full max-w-[400px]">
        <div className="mb-7 flex flex-col items-center text-center">
          <span className="mb-4 flex size-14 items-center justify-center rounded-full bg-[#173b55] text-white shadow-[0_8px_24px_rgba(23,59,85,0.22)]"><Bird size={26} strokeWidth={2.2} /></span>
          <h1 className="text-[26px] font-bold tracking-[-0.8px] text-[#1c2d3d]">Equipe SEALS</h1>
          <p className="mt-1 text-[13px] text-[#7d847f]">Entre para acessar a agenda de visitas.</p>
        </div>

        <form onSubmit={submit} className="rounded-2xl border border-[#e4e4df] bg-[#fcfcfa] p-6 shadow-[0_10px_30px_rgba(23,43,59,0.06)]">
          <label htmlFor="usuario" className="mb-2 block text-[12px] font-semibold text-[#4f5d6d]">Usuário</label>
          <div className="relative">
            <UserRound size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#a4a9b2]" />
            <input id="usuario" autoFocus autoComplete="username" autoCapitalize="none" spellCheck={false} required value={usuario} onChange={(e) => setUsuario(e.target.value)} className={`${inputClass} pl-11`} />
          </div>

          <label htmlFor="senha" className="mb-2 mt-4 block text-[12px] font-semibold text-[#4f5d6d]">Senha</label>
          <div className="relative">
            <LockKeyhole size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#a4a9b2]" />
            <input id="senha" type={show ? 'text' : 'password'} autoComplete="current-password" required value={senha} onChange={(e) => setSenha(e.target.value)} className={`${inputClass} pl-11 pr-12`} />
            <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? 'Ocultar senha' : 'Mostrar senha'} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-[#8a959f] hover:text-[#315b71]">
              {show ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>

          {error && <Notice tone="error" className="mt-4">{error}</Notice>}

          <button type="submit" disabled={busy || !usuario || !senha} className={`${primaryButton} mt-5 w-full`}>
            {busy ? <><Spinner /> Entrando…</> : 'Entrar'}
          </button>
        </form>
        <p className="mt-5 text-center text-[11px] text-[#9aa1aa]">Esqueceu a senha? Peça ao administrador para redefinir.</p>
      </div>
    </div>
  )
}
