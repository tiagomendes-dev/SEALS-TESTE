import * as webpush from 'web-push'
import type { actorOf } from './auth'
import { callScript } from './sheet'

type Actor = ReturnType<typeof actorOf>
type Target = { usuario: string; endpoint: string; subscription: webpush.PushSubscription }
export type PushMessage = { title: string; body: string; url?: string }

/** Chaves VAPID: gere com `npx web-push generate-vapid-keys` e coloque no .env.local e na Vercel. */
export function pushConfig() {
  const publicKey = process.env.VAPID_PUBLIC_KEY
  const privateKey = process.env.VAPID_PRIVATE_KEY
  if (!publicKey || !privateKey) return null
  return { publicKey, privateKey, subject: process.env.VAPID_SUBJECT || 'mailto:admin@seals.local' }
}

let ready = false
function setup() {
  const cfg = pushConfig()
  if (!cfg) return false
  if (!ready) {
    webpush.setVapidDetails(cfg.subject, cfg.publicKey, cfg.privateKey)
    ready = true
  }
  return true
}

async function deliver(actor: Actor, targets: Target[], message: PushMessage) {
  const payload = JSON.stringify(message)
  const dead: string[] = []
  let sent = 0
  await Promise.all(
    targets.map(async (t) => {
      try {
        // urgency "high" acorda o iPhone na hora; TTL de 1 dia: se o celular estiver sem sinal, ainda entrega depois.
        await webpush.sendNotification(t.subscription, payload, { TTL: 86_400, urgency: 'high', timeout: 8000 })
        sent += 1
      } catch (err: any) {
        // 404/410: o aparelho desinstalou o app ou desligou as notificações. Remove da planilha.
        if (err?.statusCode === 404 || err?.statusCode === 410) dead.push(t.endpoint)
        else console.error('[push] falha ao enviar', err?.statusCode ?? '', String(err?.body ?? err?.message ?? err).slice(0, 200))
      }
    }),
  )
  if (dead.length) await callScript('pushRemove', { actor, endpoints: dead }).catch(() => {})
  return { sent, removed: dead.length, total: targets.length }
}

/** Avisa todos os gerentes (menos quem agendou) que há uma visita nova ou reagendada. Nunca lança: o agendamento já foi salvo. */
export async function notifyManagers(actor: Actor, alert: { titulo: string; mensagem: string; data?: string }) {
  try {
    if (!setup()) return
    const r = await callScript('pushTargets', { actor })
    if (!r?.ok || !r.targets?.length) return
    await deliver(actor, r.targets, { title: alert.titulo, body: alert.mensagem, url: alert.data ? `/?data=${alert.data}` : '/' })
  } catch (err) {
    console.error('[push] notifyManagers', err)
  }
}

/** Botão "Enviar teste": manda uma notificação só para os aparelhos da própria conta. */
export async function sendTest(actor: Actor) {
  if (!setup()) return { ok: false as const, code: 'NOT_CONFIGURED', message: 'Notificações ainda não configuradas no servidor (faltam as chaves VAPID).' }
  const r = await callScript('pushTargets', { actor, only: actor.usuario })
  if (!r?.ok) return { ok: false as const, code: r?.code ?? 'INTERNAL', message: r?.message ?? 'Não foi possível enviar o teste.' }
  if (!r.targets?.length) return { ok: false as const, code: 'NOT_FOUND', message: 'Nenhum aparelho ativado nesta conta. Ative as notificações primeiro.' }
  const out = await deliver(actor, r.targets, { title: 'Teste de notificação', body: 'Deu certo! Você vai receber um aviso assim a cada novo agendamento.', url: '/' })
  if (!out.sent) return { ok: false as const, code: 'PUSH_FAILED', message: 'O envio falhou. Desative e ative as notificações de novo.' }
  return { ok: true as const, sent: out.sent }
}
