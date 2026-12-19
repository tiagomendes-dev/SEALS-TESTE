import { NextResponse } from 'next/server'
import { actorOf, getSession } from '@/lib/server/auth'
import { getsBookingAlerts } from '@/lib/permissions'
import { pushConfig, sendTest } from '@/lib/server/push'
import { callScript, forbidden, mustChangePassword, respond, sessionExpired, unreachable } from '@/lib/server/sheet'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

/** Inscrição de notificações push do celular. Só quem recebe aviso de agendamento (gerente) usa. */
async function guard() {
  const session = await getSession()
  if (!session) return { error: sessionExpired() }
  if (session.mustChange) return { error: mustChangePassword() }
  if (!getsBookingAlerts(session.role)) return { error: forbidden('Só o gerente recebe notificações de agendamento.') }
  return { session }
}

/** Diz se o servidor está configurado e entrega a chave pública que o navegador precisa para se inscrever. */
export async function GET() {
  const g = await guard()
  if ('error' in g) return g.error
  const cfg = pushConfig()
  return NextResponse.json({ ok: true, configured: Boolean(cfg), publicKey: cfg?.publicKey ?? '' })
}

export async function POST(request: Request) {
  const g = await guard()
  if ('error' in g) return g.error
  let body: any
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ ok: false, code: 'BAD_REQUEST', message: 'Requisição inválida.' }, { status: 400 })
  }
  const actor = actorOf(g.session)
  try {
    if (body?.test === true) {
      const r = await sendTest(actor)
      return NextResponse.json(r, { status: r.ok ? 200 : r.code === 'NOT_FOUND' ? 404 : 500 })
    }
    const sub = body?.subscription
    if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) {
      return NextResponse.json({ ok: false, code: 'BAD_REQUEST', message: 'Inscrição inválida.' }, { status: 400 })
    }
    return respond(await callScript('pushSubscribe', { actor, subscription: { endpoint: String(sub.endpoint), keys: { p256dh: String(sub.keys.p256dh), auth: String(sub.keys.auth) } } }))
  } catch {
    return unreachable()
  }
}

export async function DELETE(request: Request) {
  const g = await guard()
  if ('error' in g) return g.error
  const body = await request.json().catch(() => null)
  try {
    return respond(await callScript('pushUnsubscribe', { actor: actorOf(g.session), endpoint: String(body?.endpoint ?? '') }))
  } catch {
    return unreachable()
  }
}
