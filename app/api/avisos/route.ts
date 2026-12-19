import { NextResponse } from 'next/server'
import { actorOf, getSession } from '@/lib/server/auth'
import { canPostNotices } from '@/lib/permissions'
import { callScript, forbidden, mustChangePassword, respond, sessionExpired, unreachable } from '@/lib/server/sheet'

export const dynamic = 'force-dynamic'

/** Caixa de entrada: comunicados (lidos/não lidos) + visitas passadas que ainda precisam de situação. */
export async function GET() {
  const session = await getSession()
  if (!session) return sessionExpired()
  if (session.mustChange) return mustChangePassword()
  try {
    return respond(await callScript('noticeList', { actor: actorOf(session) }))
  } catch {
    return unreachable()
  }
}

export async function POST(request: Request) {
  const session = await getSession()
  if (!session) return sessionExpired()
  if (session.mustChange) return mustChangePassword()

  let body: any
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ ok: false, code: 'BAD_REQUEST', message: 'Requisição inválida.' }, { status: 400 })
  }
  const actor = actorOf(session)
  try {
    switch (body?.action) {
      case 'create':
        if (!canPostNotices(session.role)) return forbidden('Seu perfil não publica comunicados.')
        return respond(await callScript('noticeCreate', { titulo: body.titulo, mensagem: body.mensagem, actor }))
      case 'delete':
        if (!canPostNotices(session.role)) return forbidden()
        return respond(await callScript('noticeDelete', { id: body.id, actor }))
      case 'markRead':
        return respond(await callScript('noticeMarkRead', { ids: Array.isArray(body.ids) ? body.ids.slice(0, 100) : [], actor }))
      default:
        return NextResponse.json({ ok: false, code: 'BAD_REQUEST', message: 'Ação inválida.' }, { status: 400 })
    }
  } catch {
    return unreachable()
  }
}
