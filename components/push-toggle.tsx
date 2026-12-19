'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { BellRing, BellOff, Share, SquarePlus, Smartphone } from 'lucide-react'
import { ApiError, pushStatus, pushSubscribe, pushTest, pushUnsubscribe } from '@/lib/api'
import { Spinner } from './ui-bits'

type State = 'checking' | 'ios-install' | 'unsupported' | 'unconfigured' | 'off' | 'on' | 'denied'

function urlBase64ToBytes(base64: string) {
  const pad = '='.repeat((4 - (base64.length % 4)) % 4)
  const raw = atob((base64 + pad).replace(/-/g, '+').replace(/_/g, '/'))
  const out = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const isStandalone = () => (navigator as any).standalone === true || window.matchMedia('(display-mode: standalone)').matches

/**
 * Liga/desliga as notificações push deste aparelho (usado pelo gerente, dentro do sino).
 * No iPhone o push só existe para o site aberto pelo ícone da Tela de Início, por isso o passo a passo aparece enquanto
 * o site está aberto no Safari comum.
 */
export function PushToggle({ notify }: { notify: (message: string, tone?: 'success' | 'error') => void }) {
  const [state, setState] = useState<State>('checking')
  const [busy, setBusy] = useState(false)
  const key = useRef('')

  const check = useCallback(async () => {
    try {
      const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
      if (!supported) return setState(isIOS() && !isStandalone() ? 'ios-install' : 'unsupported')
      const status = await pushStatus()
      if (!status.configured) return setState('unconfigured')
      key.current = status.publicKey
      if (Notification.permission === 'denied') return setState('denied')
      const reg = await navigator.serviceWorker.register('/sw.js')
      await navigator.serviceWorker.ready
      const sub = await reg.pushManager.getSubscription()
      if (sub && Notification.permission === 'granted') {
        setState('on')
        // Mantém a planilha em dia (o aparelho pode ter renovado a inscrição desde a última vez).
        pushSubscribe(sub.toJSON()).catch(() => {})
      } else {
        setState('off')
      }
    } catch {
      setState('unsupported')
    }
  }, [])

  useEffect(() => {
    check()
  }, [check])

  async function enable() {
    if (busy) return
    setBusy(true)
    try {
      // requestPermission tem que ser a primeira coisa depois do toque (exigência do Safari).
      const permission = await Notification.requestPermission()
      if (permission !== 'granted') {
        setState(permission === 'denied' ? 'denied' : 'off')
        return
      }
      const reg = await navigator.serviceWorker.register('/sw.js')
      await navigator.serviceWorker.ready
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToBytes(key.current) }))
      await pushSubscribe(sub.toJSON())
      setState('on')
      notify('Notificações ativadas neste aparelho.')
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Não foi possível ativar as notificações. Tente novamente.', 'error')
    } finally {
      setBusy(false)
    }
  }

  async function disable() {
    if (busy) return
    setBusy(true)
    try {
      const reg = await navigator.serviceWorker.getRegistration('/sw.js')
      const sub = await reg?.pushManager.getSubscription()
      if (sub) {
        await pushUnsubscribe(sub.endpoint).catch(() => {})
        await sub.unsubscribe()
      }
      setState('off')
      notify('Notificações desativadas neste aparelho.')
    } finally {
      setBusy(false)
    }
  }

  async function test() {
    if (busy) return
    setBusy(true)
    try {
      await pushTest()
      notify('Teste enviado. Deve aparecer em instantes.')
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Não foi possível enviar o teste.', 'error')
    } finally {
      setBusy(false)
    }
  }

  if (state === 'checking') return null

  const shell = 'border-t border-[#eef0ee] bg-[#fafaf8] px-4 py-3'

  if (state === 'ios-install') {
    return (
      <div className={shell}>
        <p className="flex items-center gap-1.5 text-[12px] font-bold text-[#1c2d3d]"><Smartphone size={14} className="text-[#315b71]" /> Receber aviso no iPhone</p>
        <ol className="mt-2 space-y-1.5 text-[11px] leading-relaxed text-[#5d6e7d]">
          <li className="flex gap-2"><span className="font-bold text-[#315b71]">1.</span><span>No Safari, toque em <Share size={12} className="mx-0.5 inline -translate-y-px" /> <strong>Compartilhar</strong>.</span></li>
          <li className="flex gap-2"><span className="font-bold text-[#315b71]">2.</span><span>Escolha <SquarePlus size={12} className="mx-0.5 inline -translate-y-px" /> <strong>Adicionar à Tela de Início</strong> e confirme.</span></li>
          <li className="flex gap-2"><span className="font-bold text-[#315b71]">3.</span><span>Abra o site pelo <strong>novo ícone</strong>, entre com seu login e volte aqui no sino para ativar.</span></li>
        </ol>
      </div>
    )
  }
  if (state === 'unsupported') {
    return <p className={`${shell} text-[11px] leading-relaxed text-[#8a959f]`}>Este navegador não permite notificações push. Use o Chrome ou o Safari atualizados.</p>
  }
  if (state === 'unconfigured') {
    return <p className={`${shell} text-[11px] leading-relaxed text-[#8a959f]`}>Notificações no celular ainda não foram configuradas no servidor (chaves VAPID).</p>
  }
  if (state === 'denied') {
    return (
      <p className={`${shell} flex gap-2 text-[11px] leading-relaxed text-[#8a6a22]`}>
        <BellOff size={14} className="mt-0.5 shrink-0" />
        <span>As notificações estão bloqueadas. No iPhone: Ajustes → Notificações → SEALS → Permitir notificações. No Android: toque no cadeado ao lado do endereço → Notificações.</span>
      </p>
    )
  }

  return (
    <div className={`${shell} flex flex-wrap items-center justify-between gap-2`}>
      <div className="min-w-0">
        <p className="flex items-center gap-1.5 text-[12px] font-bold text-[#1c2d3d]">
          <BellRing size={14} className={state === 'on' ? 'text-[#2f7a62]' : 'text-[#8a959f]'} />
          {state === 'on' ? 'Notificações ativas' : 'Notificações no celular'}
        </p>
        <p className="mt-0.5 text-[10px] text-[#9aa1aa]">{state === 'on' ? 'Você recebe um aviso a cada nova visita neste aparelho.' : 'Receba um aviso na tela do celular a cada nova visita.'}</p>
      </div>
      <div className="flex items-center gap-1.5">
        {state === 'on' ? (
          <>
            <button onClick={test} disabled={busy} className="h-8 rounded-lg border border-[#e4e4df] bg-white px-2.5 text-[11px] font-semibold text-[#5d6e7d] hover:bg-[#f7f8f6] disabled:opacity-60">Enviar teste</button>
            <button onClick={disable} disabled={busy} className="h-8 rounded-lg px-2.5 text-[11px] font-semibold text-[#a94a31] hover:bg-[#fdf3f0] disabled:opacity-60">Desativar</button>
          </>
        ) : (
          <button onClick={enable} disabled={busy} className="flex h-8 items-center gap-1.5 rounded-lg bg-[#173b55] px-3 text-[11px] font-semibold text-white hover:bg-[#214d69] disabled:opacity-60">
            {busy && <Spinner className="size-3" />} Ativar notificações
          </button>
        )}
      </div>
    </div>
  )
}
