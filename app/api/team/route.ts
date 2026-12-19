import { NextResponse } from 'next/server'
import { actorOf, defaultPassword, getSession, hashPassword } from '@/lib/server/auth'
import { canManageTeam } from '@/lib/permissions'
import { callScript, forbidden, mustChangePassword, respond, sessionExpired, unreachable } from '@/lib/server/sheet'

export const dynamic = 'force-dynamic'

// ação do site → ação do Apps Script (as regras de quem pode o quê são conferidas lá também)
const ACTIONS: Record<string, string> = {
  createBroker: 'teamCreateBroker',
  createAccess: 'teamCreateAccess',
  createCoordinator: 'teamCreateCoordinator',
  createManager: 'teamCreateManager', // só administrador
  resetPassword: 'teamResetPassword',
  deleteBroker: 'teamDeleteBroker',
  deleteUser: 'teamDeleteUser',
}
const USER_RE = /^[a-z0-9._-]{3,30}$/

const bad = (message: string) => NextResponse.json({ ok: false, code: 'VALIDATION', message }, { status: 400 })

/** Gestão de gerentes, coordenadores e corretores. Entram aqui só administrador e gerente. */
export async function GET() {
  const session = await getSession()
  if (!session) return sessionExpired()
  if (session.mustChange) return mustChangePassword()
  if (!canManageTeam(session.role)) return forbidden()
  try {
    const r = await callScript('teamOverview', { actor: actorOf(session) })
    if (r?.ok) {
      r.team.masterUser = (process.env.ADMIN_USER ?? 'admin').trim().toLowerCase()
      r.team.defaultPassword = defaultPassword()
    }
    return respond(r)
  } catch {
    return unreachable()
  }
}

export async function POST(request: Request) {
  const session = await getSession()
  if (!session) return sessionExpired()
  if (session.mustChange) return mustChangePassword()
  if (!canManageTeam(session.role)) return forbidden()

  let body: any
  try {
    body = await request.json()
  } catch {
    return bad('Requisição inválida.')
  }
  const script = ACTIONS[body?.action]
  if (!script) return bad('Ação inválida.')
  if (body.action === 'createManager' && session.role !== 'admin') return forbidden('Só o administrador cadastra gerentes.')

  const nome = String(body.nome ?? '').trim()
  const usuario = String(body.usuario ?? '').trim().toLowerCase()
  const masterUser = (process.env.ADMIN_USER ?? 'admin').trim().toLowerCase()
  const payload: Record<string, unknown> = { nome, usuario }

  if (['createBroker', 'createAccess', 'createCoordinator', 'createManager'].includes(body.action)) {
    if (!nome) return bad('Informe o nome.')
    if (!USER_RE.test(usuario)) return bad('Usuário: 3 a 30 caracteres, só letras minúsculas, números, ponto, hífen ou sublinhado.')
    if (usuario === masterUser) return bad('Esse usuário é reservado.')
  }
  // Toda conta nova (ou redefinida) recebe a senha padrão e é obrigada a trocá-la no primeiro acesso.
  if (body.action !== 'deleteBroker' && body.action !== 'deleteUser') payload.senhaHash = hashPassword(defaultPassword())
  if (body.action === 'resetPassword' && usuario === masterUser) return bad('A senha do administrador do sistema é definida nas variáveis do site.')

  try {
    const r = await callScript(script, { ...payload, actor: actorOf(session) })
    if (r?.ok) {
      r.team.masterUser = masterUser
      r.team.defaultPassword = defaultPassword()
    }
    return respond(r)
  } catch {
    return unreachable()
  }
}
