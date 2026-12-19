'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError, fetchAgenda } from './api'
import type { AgendaData } from './types'

export type Sync = 'loading' | 'ok' | 'syncing' | 'offline'

const POLL_MS = 20_000

/**
 * Cópia em memória da última agenda carregada. Ao trocar de Agenda ↔ Dashboard a tela abre na hora
 * com esses dados e só confere em segundo plano se algo mudou. Sai da memória no logout (recarrega a página).
 */
let memo: { data: AgendaData; at: Date } | null = null

/**
 * Carrega a agenda da planilha e a mantém atualizada. Usado pela agenda e pelo dashboard.
 *  - abre instantâneo com a cópia em memória (se houver);
 *  - a cada 20 s, ao voltar para a aba ou ao reconectar, pergunta "mudou algo desde a versão X?" — se não mudou,
 *    a resposta é minúscula e nada é redesenhado;
 *  - `begin` permite atualizar a tela na hora (otimista) e confirmar/desfazer quando o servidor responder.
 */
export function useAgenda() {
  const [data, setData] = useState<AgendaData | null>(memo?.data ?? null)
  const [loadError, setLoadError] = useState<ApiError | null>(null)
  const [sync, setSync] = useState<Sync>(memo ? 'ok' : 'loading')
  const [syncedAt, setSyncedAt] = useState<Date | null>(memo?.at ?? null)

  const version = useRef<string | undefined>(memo?.data.version)
  // Evita que uma atualização automática antiga sobrescreva o resultado de um salvamento mais novo.
  const mutationSeq = useRef(0)
  // Enquanto há salvamento em andamento, as atualizações automáticas esperam (senão a tela "pisca" de volta).
  const pending = useRef(0)
  const inflight = useRef(false)

  const store = useCallback((next: AgendaData) => {
    const at = new Date()
    memo = { data: next, at }
    version.current = next.version
    setData(next)
    setLoadError(null)
    setSyncedAt(at)
    setSync('ok')
  }, [])

  const refresh = useCallback(
    async (silent: boolean) => {
      if (inflight.current || pending.current > 0) return
      inflight.current = true
      const seq = mutationSeq.current
      setSync((s) => (s === 'loading' ? s : 'syncing'))
      try {
        // Atualização silenciosa manda a versão que já temos; o botão "atualizar" sempre baixa tudo.
        const fresh = await fetchAgenda(silent ? version.current : undefined)
        if (seq !== mutationSeq.current) return
        if (fresh === null) {
          const at = new Date()
          if (memo) memo.at = at
          setSyncedAt(at)
          setSync('ok')
        } else {
          store(fresh)
        }
      } catch (err) {
        if (seq !== mutationSeq.current) return
        setSync('offline')
        if (!silent) setLoadError(err instanceof ApiError ? err : new ApiError('NETWORK', 'Não foi possível carregar a agenda.'))
      } finally {
        inflight.current = false
      }
    },
    [store],
  )

  useEffect(() => {
    // Com cópia em memória, a primeira conferência já é por versão (quase de graça).
    refresh(Boolean(memo))
    const tick = () => {
      if (!document.hidden) refresh(true)
    }
    const id = window.setInterval(tick, POLL_MS)
    window.addEventListener('focus', tick)
    window.addEventListener('online', tick)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(id)
      window.removeEventListener('focus', tick)
      window.removeEventListener('online', tick)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [refresh])

  /** Aplica o retorno de um salvamento (a planilha já devolve o estado novo). */
  const applyData = useCallback(
    (next: AgendaData) => {
      mutationSeq.current += 1
      store(next)
    },
    [store],
  )

  /**
   * Atualização otimista: mostra o resultado agora e devolve como confirmar (com o dado real do servidor) ou desfazer.
   *   const tx = begin((d) => ({ ...d, appointments: ... }))
   *   try { tx.commit((await salvar()).data) } catch { tx.rollback() }
   */
  const begin = useCallback((change: (d: AgendaData) => AgendaData) => {
    mutationSeq.current += 1
    pending.current += 1
    const before = memo?.data ?? null
    setData((cur) => {
      if (!cur) return cur
      const next = change(cur)
      memo = { data: next, at: memo?.at ?? new Date() }
      return next
    })
    let done = false
    const finish = () => {
      if (done) return false
      done = true
      pending.current = Math.max(0, pending.current - 1)
      return true
    }
    return {
      commit(next: AgendaData) {
        if (finish()) applyData(next)
      },
      rollback() {
        if (!finish()) return
        mutationSeq.current += 1
        if (before) {
          memo = { data: before, at: memo?.at ?? new Date() }
          setData(before)
        }
      },
    }
  }, [applyData])

  const retry = useCallback(() => {
    setSync('loading')
    refresh(false)
  }, [refresh])

  return { data, loadError, sync, syncedAt, refresh, retry, applyData, begin }
}
