import { NextResponse } from 'next/server'
import { COOKIE, clearFails, hashPassword, lockedFor, registerFail, safeEqual, sessionCookieOptions, signSession, verifyPassword, type Session } from '@/lib/server/auth'
import { callScript } from '@/lib/server/sheet'

export const dynamic = 'force-dynamic'

const bad = (message: string, status = 401, code = 'INVALID') => NextResponse.json({ ok: false, code, message }, { status })
// Hash falso só para gastar o mesmo tempo quando o usuário não existe.
const DUMMY = hashPassword('nao-existe')

export async function POST(request: Request) {
  let body: any
  try {
    body = await request.json()
  } catch {
    return bad('Requisição inválida.', 400, 'BAD_REQUEST')
  }
  const usuario = String(body?.usuario ?? '').trim().toLowerCase()
  const senha = String(body?.senha ?? '')
  if (!usuario || !senha) return bad('Informe usuário e senha.', 400, 'VALIDATION')

  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'local'
  const key = `${ip}|${usuario}`
  const wait = lockedFor(key)
  if (wait) return bad(`Muitas tentativas. Aguarde ${wait} s e tente de novo.`, 429, 'LOCKED')

  let session: Session | null = null

  const masterUser = (process.env.ADMIN_USER ?? 'admin').trim().toLowerCase()
  const masterPass = process.env.ADMIN_PASSWORD ?? ''
  if (masterPass && usuario === masterUser) {
    if (safeEqual(senha, masterPass)) session = { usuario, nome: 'Administrador', role: 'admin', corretor: '', master: true, mustChange: false }
  } else {
    let found: any = null
    try {
      const r = await callScript('authGetUser', { usuario })
      if (r?.ok) found = r.user
      else if (r?.code && r.code !== 'NOT_FOUND') return bad(r.message ?? 'Não foi possível entrar agora.', 502, 'NETWORK')
    } catch {
      return bad('Não foi possível falar com a planilha. Tente novamente.', 502, 'NETWORK')
    }
    const okPass = verifyPassword(senha, found?.senhaHash ?? DUMMY)
    if (found && okPass) {
      session = {
        usuario: found.usuario,
        nome: found.nome,
        role: ['gerente', 'coordenador', 'corretor'].includes(found.papel) ? found.papel : 'corretor',
        corretor: found.corretor ?? '',
        master: false,
        mustChange: found.trocarSenha === 'Sim',
      }
    }
  }

  if (!session) {
    registerFail(key)
    return bad('Usuário ou senha incorretos.')
  }
  clearFails(key)
  const res = NextResponse.json({ ok: true, mustChange: session.mustChange, user: { usuario: session.usuario, nome: session.nome, role: session.role, corretor: session.corretor } })
  res.cookies.set(COOKIE, signSession(session), sessionCookieOptions)
  return res
}
