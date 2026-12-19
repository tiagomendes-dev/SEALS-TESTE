import { NextResponse } from 'next/server'
import { COOKIE, actorOf, defaultPassword, getSession, hashPassword, safeEqual, sessionCookieOptions, signSession, verifyPassword } from '@/lib/server/auth'
import { callScript, sessionExpired, unreachable } from '@/lib/server/sheet'

export const dynamic = 'force-dynamic'

const bad = (message: string, status = 400, code = 'VALIDATION') => NextResponse.json({ ok: false, code, message }, { status })

/** Troca a própria senha: obrigatória no 1º acesso com a senha padrão; voluntária (pedindo a atual) depois. */
export async function POST(request: Request) {
  const session = await getSession()
  if (!session) return sessionExpired()
  if (session.master) return bad('A senha do administrador do sistema é definida nas variáveis do site (ADMIN_PASSWORD).')

  let body: any
  try {
    body = await request.json()
  } catch {
    return bad('Requisição inválida.')
  }
  const nova = String(body?.nova ?? '')
  const atual = String(body?.atual ?? '')
  if (nova.length < 8) return bad('A nova senha precisa ter pelo menos 8 caracteres.')
  if (safeEqual(nova, defaultPassword())) return bad('Escolha uma senha diferente da senha padrão.')

  try {
    if (!session.mustChange) {
      const r = await callScript('authGetUser', { usuario: session.usuario })
      if (!r?.ok || !verifyPassword(atual, r.user.senhaHash)) return bad('A senha atual está incorreta.', 401, 'INVALID')
    }
    // Com a senha padrão pendente o Apps Script só aceita esta ação; o actor é conferido lá.
    const r = await callScript('selfSetPassword', { senhaHash: hashPassword(nova), actor: actorOf(session) })
    if (!r?.ok) return NextResponse.json(r, { status: r?.code === 'SESSION_EXPIRED' ? 401 : 400 })
  } catch {
    return unreachable()
  }

  const res = NextResponse.json({ ok: true })
  res.cookies.set(COOKIE, signSession({ ...session, mustChange: false }), sessionCookieOptions)
  return res
}
