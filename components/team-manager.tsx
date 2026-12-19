'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Info, KeyRound, Plus, ShieldCheck, Trash2, UserCog, UsersRound } from 'lucide-react'
import { ApiError, fetchTeam, teamAction } from '@/lib/api'
import type { SessionUser, TeamData } from '@/lib/types'
import { SiteHeader } from './site-header'
import { Spinner, ToastStack, initials, inputClass, primaryButton, type Toast } from './ui-bits'

type Kind = 'broker' | 'coordinator' | 'manager'
type Dialog =
  | { type: 'new'; kind: Kind }
  | { type: 'access'; nome: string } // criar acesso para corretor antigo, sem login
  | { type: 'reset'; usuario: string; nome: string }
  | { type: 'delete'; kind: Kind; id: string; nome: string }

const small = inputClass.replace('h-12', 'h-10')
const KIND_LABEL: Record<Kind, string> = { broker: 'Corretor', coordinator: 'Coordenador', manager: 'Gerente' }

const slug = (name: string) =>
  name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .join('.')
    .replace(/[^a-z0-9.]/g, '')

export function TeamManager({ user }: { user: SessionUser }) {
  const isAdmin = user.role === 'admin'
  const [team, setTeam] = useState<TeamData | null>(null)
  const [loadError, setLoadError] = useState('')
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [toasts, setToasts] = useState<Toast[]>([])
  const toastId = useRef(0)

  const dismiss = (id: number) => setToasts((l) => l.filter((t) => t.id !== id))
  const notify = useCallback((message: string, tone: Toast['tone'] = 'success') => {
    const id = ++toastId.current
    setToasts((l) => [...l.slice(-2), { id, tone, message }])
    window.setTimeout(() => setToasts((l) => l.filter((t) => t.id !== id)), tone === 'error' ? 6000 : 8000)
  }, [])

  useEffect(() => {
    fetchTeam().then(setTeam).catch((e) => setLoadError(e instanceof ApiError ? e.message : 'Não foi possível carregar a equipe.'))
  }, [])

  async function run(action: string, payload: Record<string, string>, success: (t: TeamData) => string) {
    try {
      const next = await teamAction(action, payload)
      setTeam(next)
      setDialog(null)
      notify(success(next))
    } catch (e) {
      notify(e instanceof ApiError ? e.message : 'Algo deu errado. Tente novamente.', 'error')
      throw e
    }
  }

  const pw = team?.defaultPassword ?? ''

  return (
    <div className="min-h-screen bg-[#f3f2ee] text-[#202b3b]">
      <ToastStack toasts={toasts} onDismiss={dismiss} />
      <SiteHeader current="equipe" user={user} />

      <main className="mx-auto max-w-[1100px] px-4 py-6 pb-24 md:px-8 md:py-9 md:pb-9">
        <div className="mb-6 flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
          <div>
            <h1 className="text-[28px] font-bold tracking-[-1px] text-[#1c2d3d] md:text-[32px]">Equipe</h1>
            <p className="mt-1 text-[13px] text-[#7d847f]">Cadastre quem acessa o site e redefina senhas.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {isAdmin && <button onClick={() => setDialog({ type: 'new', kind: 'manager' })} className="flex h-11 items-center gap-2 rounded-xl border border-[#d9dfe3] bg-white px-4 text-[13px] font-semibold text-[#315b71] transition hover:bg-[#f6f8f9]"><ShieldCheck size={16} /> Novo gerente</button>}
            <button onClick={() => setDialog({ type: 'new', kind: 'coordinator' })} className="flex h-11 items-center gap-2 rounded-xl border border-[#d9dfe3] bg-white px-4 text-[13px] font-semibold text-[#315b71] transition hover:bg-[#f6f8f9]"><UserCog size={16} /> Novo coordenador</button>
            <button onClick={() => setDialog({ type: 'new', kind: 'broker' })} className="flex h-11 items-center gap-2 rounded-xl bg-[#173b55] px-5 text-[13px] font-semibold text-white shadow-[0_4px_10px_rgba(23,59,85,0.12)] transition hover:bg-[#214d69]"><Plus size={17} /> Novo corretor</button>
          </div>
        </div>

        {pw && (
          <p className="mb-7 flex items-start gap-2.5 rounded-xl border border-[#dbe7ee] bg-[#f1f7fa] px-4 py-3 text-[12px] leading-relaxed text-[#43647a]">
            <Info size={15} className="mt-0.5 shrink-0" />
            <span>Contas novas (e senhas redefinidas) usam a senha padrão <strong className="font-mono font-semibold">{pw}</strong>. No primeiro acesso a pessoa é obrigada a criar uma senha própria.</span>
          </p>
        )}

        {loadError ? (
          <p className="rounded-2xl border border-[#f0d3ca] bg-[#fdf3f0] p-6 text-center text-[13px] text-[#a94a31]">{loadError}</p>
        ) : !team ? (
          <div aria-busy="true" className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="h-[68px] animate-pulse rounded-2xl border border-[#e4e4df] bg-white" />)}</div>
        ) : (
          <>
            {isAdmin && (
              <Section icon={<ShieldCheck size={13} />} title={`Gerentes · ${team.managers.length}`} hint="Cadastram corretores e coordenadores, veem a agenda e o dashboard.">
                {team.managers.length === 0 && <Empty>Nenhum gerente cadastrado.</Empty>}
                {team.managers.map((a) => (
                  <Row key={a.usuario} name={a.nome} sub={`usuário: ${a.usuario}`} pending={a.trocarSenha}>
                    <IconBtn label={`Redefinir senha de ${a.nome}`} onClick={() => setDialog({ type: 'reset', usuario: a.usuario, nome: a.nome })}><KeyRound size={14} /></IconBtn>
                    <IconBtn danger label={`Excluir ${a.nome}`} onClick={() => setDialog({ type: 'delete', kind: 'manager', id: a.usuario, nome: a.nome })}><Trash2 size={14} /></IconBtn>
                  </Row>
                ))}
              </Section>
            )}

            <Section icon={<UserCog size={13} />} title={`Coordenadores · ${team.coordinators.length}`} hint="Marcam agendamentos, veem o dashboard da equipe e publicam comunicados.">
              {team.coordinators.length === 0 && <Empty>Nenhum coordenador cadastrado.</Empty>}
              {team.coordinators.map((a) => (
                <Row key={a.usuario} name={a.nome} sub={`usuário: ${a.usuario}`} pending={a.trocarSenha}>
                  <IconBtn label={`Redefinir senha de ${a.nome}`} onClick={() => setDialog({ type: 'reset', usuario: a.usuario, nome: a.nome })}><KeyRound size={14} /></IconBtn>
                  <IconBtn danger label={`Excluir ${a.nome}`} onClick={() => setDialog({ type: 'delete', kind: 'coordinator', id: a.usuario, nome: a.nome })}><Trash2 size={14} /></IconBtn>
                </Row>
              ))}
            </Section>

            <Section icon={<UsersRound size={13} />} title={`Corretores · ${team.brokers.length}`} hint="Cadastram e alteram só as próprias visitas e veem só o próprio dashboard.">
              {team.brokers.length === 0 && <Empty>Nenhum corretor cadastrado.</Empty>}
              {team.brokers.map((b) => (
                <Row key={b.nome} name={b.nome} sub={b.usuario ? `usuário: ${b.usuario}` : 'Sem acesso ao site'} warn={!b.usuario} pending={b.trocarSenha}>
                  {b.usuario ? (
                    <IconBtn label={`Redefinir senha de ${b.nome}`} onClick={() => setDialog({ type: 'reset', usuario: b.usuario, nome: b.nome })}><KeyRound size={14} /></IconBtn>
                  ) : (
                    <button onClick={() => setDialog({ type: 'access', nome: b.nome })} className="h-8 rounded-lg bg-[#edf5ef] px-3 text-[11px] font-semibold text-[#3e806c] hover:bg-[#e2efe7]">Criar acesso</button>
                  )}
                  <IconBtn danger label={`Excluir ${b.nome}`} onClick={() => setDialog({ type: 'delete', kind: 'broker', id: b.nome, nome: b.nome })}><Trash2 size={14} /></IconBtn>
                </Row>
              ))}
            </Section>

            <p className="max-w-[760px] text-[11px] leading-relaxed text-[#9aa1aa]">
              Administrador do sistema: <span className="font-mono">{team.masterUser}</span> (acesso total; a senha fica nas variáveis do servidor).
              Excluir um corretor remove o acesso dele na hora, mas as visitas que ele cadastrou continuam na planilha e nos números do dashboard.
            </p>
          </>
        )}
      </main>

      {dialog && <DialogView dialog={dialog} pw={pw} onClose={() => setDialog(null)} run={run} />}
    </div>
  )
}

function Section({ icon, title, hint, children }: { icon: React.ReactNode; title: string; hint: string; children: React.ReactNode }) {
  return (
    <section className="mb-8">
      <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#8a959f]">{icon} {title}</p>
      <p className="mb-3 mt-1 text-[11px] text-[#9aa1aa]">{hint}</p>
      <div className="divide-y divide-[#eef0ee] overflow-hidden rounded-2xl border border-[#e4e4df] bg-white">{children}</div>
    </section>
  )
}

const Empty = ({ children }: { children: React.ReactNode }) => <p className="p-6 text-center text-[12px] text-[#9aa1aa]">{children}</p>

function Row({ name, sub, warn, pending, children }: { name: string; sub: string; warn?: boolean; pending?: boolean; children?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3.5 sm:px-5">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#e8eff2] text-[11px] font-bold text-[#315b71]">{initials(name)}</span>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 truncate text-[13px] font-bold text-[#293b4d]">{name}{pending && <span className="shrink-0 rounded-full bg-[#fbf3e1] px-2 py-0.5 text-[9px] font-semibold text-[#8a6a22]">Ainda não trocou a senha</span>}</p>
        <p className={`mt-0.5 truncate text-[11px] ${warn ? 'text-[#a9792f]' : 'text-[#9aa1aa]'}`}>{sub}</p>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">{children}</div>
    </div>
  )
}

function IconBtn({ label, danger, onClick, children }: { label: string; danger?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} aria-label={label} title={label} className={`flex size-10 items-center justify-center rounded-lg border transition sm:size-8 ${danger ? 'border-[#f3dcd5] text-[#c0553a] hover:bg-[#fdf3f0]' : 'border-[#e9ebef] text-[#657384] hover:bg-[#f8f9fa]'}`}>{children}</button>
  )
}

function DialogView({ dialog, pw, onClose, run }: { dialog: Dialog; pw: string; onClose: () => void; run: (a: string, p: Record<string, string>, ok: (t: TeamData) => string) => Promise<void> }) {
  const [nome, setNome] = useState(dialog.type === 'access' ? dialog.nome : '')
  const [usuario, setUsuario] = useState(dialog.type === 'access' ? slug(dialog.nome) : '')
  const [edited, setEdited] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onClose])

  const wantsName = dialog.type === 'new'
  const wantsUser = dialog.type === 'new' || dialog.type === 'access'

  const kind = dialog.type === 'new' || dialog.type === 'delete' ? dialog.kind : 'broker'
  const title =
    dialog.type === 'new' ? `Novo ${KIND_LABEL[dialog.kind].toLowerCase()}`
    : dialog.type === 'access' ? `Criar acesso para ${dialog.nome}`
    : dialog.type === 'reset' ? `Redefinir senha de ${dialog.nome}?`
    : `Excluir ${dialog.nome}?`

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    const created = (t: string) => `${t} criado. Senha inicial: ${pw}`
    try {
      if (dialog.type === 'new') {
        const action = dialog.kind === 'broker' ? 'createBroker' : dialog.kind === 'coordinator' ? 'createCoordinator' : 'createManager'
        await run(action, { nome, usuario }, () => created(KIND_LABEL[dialog.kind]))
      } else if (dialog.type === 'access') await run('createAccess', { nome: dialog.nome, usuario }, () => `Acesso criado. Senha inicial: ${pw}`)
      else if (dialog.type === 'reset') await run('resetPassword', { usuario: dialog.usuario }, () => `Senha redefinida para a padrão (${pw}). Será pedida uma nova no próximo acesso.`)
      else await run(dialog.kind === 'broker' ? 'deleteBroker' : 'deleteUser', dialog.kind === 'broker' ? { nome: dialog.id } : { usuario: dialog.id }, () => 'Excluído.')
    } catch {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-[#12202c]/40 p-4 backdrop-blur-[2px] sm:items-center" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <form onSubmit={submit} role="dialog" aria-modal="true" aria-label={title} className="toast-in w-full max-w-[420px] rounded-2xl border border-[#e4e4df] bg-[#fcfcfa] p-6 shadow-[0_20px_60px_rgba(23,43,59,0.25)]">
        <h2 className="text-[17px] font-bold text-[#1c2d3d]">{title}</h2>
        {dialog.type === 'delete' ? (
          <p className="mt-2 text-[12px] leading-relaxed text-[#6f7c88]">
            {kind === 'broker' ? 'O acesso é removido na hora. As visitas dele continuam na planilha.' : 'A conta deixa de poder entrar no site.'}
          </p>
        ) : dialog.type === 'reset' ? (
          <p className="mt-2 text-[12px] leading-relaxed text-[#6f7c88]">A senha volta para a padrão e a pessoa precisará criar uma nova ao entrar.</p>
        ) : (
          <div className="mt-4 space-y-3.5">
            {wantsName && <Input label="Nome" value={nome} onChange={(v) => { setNome(v); if (!edited) setUsuario(slug(v)) }} autoFocus placeholder="Como aparece no site" />}
            {wantsUser && <Input label="Usuário de login" value={usuario} onChange={(v) => { setEdited(true); setUsuario(v.toLowerCase()) }} autoFocus={!wantsName} placeholder="ex.: joao.silva" mono />}
            <p className="rounded-lg bg-[#f1f7fa] px-3 py-2 text-[11px] leading-relaxed text-[#43647a]">Senha inicial: <strong className="font-mono">{pw}</strong>. No primeiro acesso a pessoa cria a própria senha.</p>
          </div>
        )}
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={busy} className="h-10 rounded-xl px-4 text-[12px] font-semibold text-[#78838f] hover:bg-[#f6f7f8] disabled:opacity-60">Cancelar</button>
          <button type="submit" disabled={busy || (wantsName && !nome.trim()) || (wantsUser && usuario.length < 3)} className={dialog.type === 'delete' ? 'flex h-10 items-center gap-2 rounded-xl bg-[#c0553a] px-5 text-[12px] font-semibold text-white hover:bg-[#a94a31] disabled:opacity-60' : primaryButton.replace('h-11', 'h-10')}>
            {busy && <Spinner className="size-3.5" />} {dialog.type === 'delete' ? 'Excluir' : dialog.type === 'reset' ? 'Redefinir' : 'Salvar'}
          </button>
        </div>
      </form>
    </div>
  )
}

function Input({ label, value, onChange, placeholder, mono, autoFocus }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; mono?: boolean; autoFocus?: boolean }) {
  return (
    <label className="block text-[12px] font-semibold text-[#4f5d6d]">
      {label}
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} autoFocus={autoFocus} autoComplete="off" autoCapitalize="none" spellCheck={false} className={`mt-1.5 ${small} ${mono ? 'font-mono' : ''}`} />
    </label>
  )
}
