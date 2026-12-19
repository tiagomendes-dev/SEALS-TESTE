import { NextResponse, after } from 'next/server'
import { actorOf, getSession } from '@/lib/server/auth'
import { canDeleteVisits, canUseAgenda } from '@/lib/permissions'
import { notifyManagers } from '@/lib/server/push'
import { callScript, forbidden, mustChangePassword, respond, sessionExpired, unreachable } from '@/lib/server/sheet'

export const dynamic = 'force-dynamic'
// O push é enviado depois de responder; dá folga para a função terminar o envio.
export const maxDuration = 30

const ACTIONS = new Set(['createAppointment', 'updateAppointment', 'deleteAppointment', 'setStatus', 'reschedule'])

/**
 * Ponte entre o site e o Apps Script da planilha.
 * A URL do Apps Script fica só no servidor (variável de ambiente), nunca no navegador.
 * Toda chamada exige sessão; as regras de permissão são aplicadas aqui e de novo no Apps Script.
 */
export async function GET(request: Request) {
  const session = await getSession()
  if (!session) return sessionExpired()
  if (session.mustChange) return mustChangePassword()
  // `since` = versão que o navegador já tem; se nada mudou, o Apps Script responde só { unchanged: true }.
  const since = (new URL(request.url).searchParams.get('since') ?? '').slice(0, 40)
  try {
    // O Apps Script confere se a conta ainda existe (conta apagada perde o acesso na hora).
    return respond(await callScript('snapshot', { actor: actorOf(session), since }))
  } catch {
    return unreachable()
  }
}

export async function POST(request: Request) {
  const session = await getSession()
  if (!session) return sessionExpired()
  if (session.mustChange) return mustChangePassword()
  if (!canUseAgenda(session.role)) return forbidden('Seu perfil não usa a agenda.')

  let payload: any
  try {
    payload = await request.json()
  } catch {
    return NextResponse.json({ ok: false, code: 'BAD_REQUEST', message: 'Requisição inválida.' }, { status: 400 })
  }
  if (!ACTIONS.has(payload?.action)) {
    return NextResponse.json({ ok: false, code: 'BAD_REQUEST', message: 'Ação inválida.' }, { status: 400 })
  }
  if (payload.action === 'deleteAppointment' && !canDeleteVisits(session.role)) {
    return forbidden('Só administrador e gerente excluem visitas. Use a situação “Cancelada”.')
  }

  const { action, actor: _ignored, token: _t, ...rest } = payload
  // Corretor só cadastra/edita para si mesmo (o Apps Script confere de novo, dentro da trava).
  if (session.role === 'corretor' && (action === 'createAppointment' || action === 'updateAppointment')) rest.corretor = session.corretor

  try {
    const actor = actorOf(session)
    const result = await callScript(action, { ...rest, actor })
    // Visita nova ou reagendada: o Apps Script devolve o texto do aviso; o push para os gerentes sai logo depois da resposta.
    if (result?.ok && result.alert) {
      const { alert, ...clean } = result
      after(() => notifyManagers(actor, alert))
      return respond(clean)
    }
    return respond(result)
  } catch {
    return unreachable()
  }
}
