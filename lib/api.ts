import type { AgendaData, AppointmentInput, Notice, Pending, Status, TeamData } from './types'

export class ApiError extends Error {
  code: string
  suggestion?: string
  constructor(code: string, message: string, suggestion?: string) {
    super(message)
    this.code = code
    this.suggestion = suggestion
  }
}

async function parse(res: Response): Promise<{ data: AgendaData; id?: string; unchanged?: boolean }> {
  let body: any = null
  try {
    body = await res.json()
  } catch {
    throw new ApiError('NETWORK', 'Não foi possível falar com a planilha. Tente novamente.')
  }
  if (body?.code === 'SESSION_EXPIRED' && typeof window !== 'undefined') {
    window.location.href = '/login'
    throw new ApiError('SESSION_EXPIRED', 'Sua sessão expirou. Entre novamente.')
  }
  if (body?.code === 'PASSWORD_CHANGE' && typeof window !== 'undefined') {
    window.location.href = '/trocar-senha'
    throw new ApiError('PASSWORD_CHANGE', 'Crie uma nova senha para continuar.')
  }
  if (!res.ok || !body?.ok) {
    throw new ApiError(body?.code ?? 'INTERNAL', body?.message ?? 'Algo deu errado. Tente novamente.', body?.suggestion || undefined)
  }
  return { data: body.data as AgendaData, id: body.id, unchanged: body.unchanged === true }
}

/** Com `since` (versão que o navegador já tem), devolve null se nada mudou na planilha. */
export async function fetchAgenda(since?: string) {
  const res = await fetch(`/api/agenda${since ? `?since=${encodeURIComponent(since)}` : ''}`, { cache: 'no-store' })
  const r = await parse(res)
  return r.unchanged ? null : r.data
}

async function send(payload: Record<string, unknown>) {
  let res: Response
  try {
    res = await fetch('/api/agenda', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
  } catch {
    throw new ApiError('NETWORK', 'Sem conexão. Verifique sua internet e tente novamente.')
  }
  return parse(res)
}

export const createAppointment = (input: AppointmentInput) => send({ action: 'createAppointment', ...input })
export const updateAppointment = (id: string, input: AppointmentInput) => send({ action: 'updateAppointment', id, ...input })
export const deleteAppointment = (id: string) => send({ action: 'deleteAppointment', id })
export const setStatus = (id: string, status: Exclude<Status, 'Reagendada'>) => send({ action: 'setStatus', id, status })
export const reschedule = (id: string, data: string, hora: string) => send({ action: 'reschedule', id, data, hora })

// ───────── Conta e equipe ─────────
async function json(res: Response) {
  let body: any = null
  try {
    body = await res.json()
  } catch {
    throw new ApiError('NETWORK', 'Não foi possível falar com o servidor. Tente novamente.')
  }
  if (body?.code === 'SESSION_EXPIRED' && typeof window !== 'undefined') {
    window.location.href = '/login'
    throw new ApiError('SESSION_EXPIRED', 'Sua sessão expirou. Entre novamente.')
  }
  if (body?.code === 'PASSWORD_CHANGE' && typeof window !== 'undefined') {
    window.location.href = '/trocar-senha'
    throw new ApiError('PASSWORD_CHANGE', 'Crie uma nova senha para continuar.')
  }
  if (!res.ok || !body?.ok) throw new ApiError(body?.code ?? 'INTERNAL', body?.message ?? 'Algo deu errado. Tente novamente.')
  return body
}

const post = (url: string, payload: unknown) =>
  fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }).catch(() => {
    throw new ApiError('NETWORK', 'Sem conexão. Verifique sua internet e tente novamente.')
  })

export const login = async (usuario: string, senha: string) => json(await post('/api/auth/login', { usuario, senha }))
export const logout = async () => {
  await post('/api/auth/logout', {})
}

export async function fetchTeam() {
  return (await json(await fetch('/api/team', { cache: 'no-store' }))).team as TeamData
}
export async function teamAction(action: string, payload: Record<string, string>) {
  return (await json(await post('/api/team', { action, ...payload }))).team as TeamData
}

export const changePassword = async (nova: string, atual = '') => json(await post('/api/auth/password', { nova, atual }))

// ───────── Comunicados e avisos ─────────
export type Inbox = { notices: Notice[]; pending: Pending[] }
const inbox = (b: any): Inbox => ({ notices: b.notices ?? [], pending: b.pending ?? [] })

export async function fetchInbox() {
  return inbox(await json(await fetch('/api/avisos', { cache: 'no-store' })))
}
export const createNotice = async (titulo: string, mensagem: string) => inbox(await json(await post('/api/avisos', { action: 'create', titulo, mensagem })))
export const deleteNotice = async (id: string) => inbox(await json(await post('/api/avisos', { action: 'delete', id })))
export const markNoticesRead = async (ids: string[]) => inbox(await json(await post('/api/avisos', { action: 'markRead', ids })))

// ───────── Notificações push (celular do gerente) ─────────
export async function pushStatus() {
  const b = await json(await fetch('/api/push', { cache: 'no-store' }))
  return { configured: b.configured === true, publicKey: String(b.publicKey ?? '') }
}
export const pushSubscribe = async (subscription: unknown) => json(await post('/api/push', { subscription }))
export const pushTest = async () => json(await post('/api/push', { test: true }))
export async function pushUnsubscribe(endpoint: string) {
  const res = await fetch('/api/push', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint }) }).catch(() => {
    throw new ApiError('NETWORK', 'Sem conexão. Verifique sua internet e tente novamente.')
  })
  return json(res)
}
