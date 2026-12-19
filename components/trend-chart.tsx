'use client'

import { useState } from 'react'
import type { Status } from '@/lib/types'
import type { Bucket } from '@/lib/stats'
import { STATUS_COLOR } from './ui-bits'

const W = 640
const H = 190
const PAD = { l: 26, r: 6, t: 8, b: 22 }
// Ordem do empilhamento, de baixo para cima.
const STACK: Status[] = ['Realizada', 'Agendada', 'Reagendada', 'Cancelada']
const PLURAL: Record<Status, string> = { Agendada: 'agendados', Realizada: 'realizados', Cancelada: 'cancelados', Reagendada: 'reagendados' }

/** Barras empilhadas por situação ao longo do tempo (dia, semana ou mês, conforme o período). Passe o mouse ou toque numa barra para ver os números. */
export function TrendChart({ buckets, label }: { buckets: Bucket[]; label: string }) {
  const [hover, setHover] = useState<number | null>(null)
  const max = Math.max(1, ...buckets.map((b) => b.total))
  const niceMax = max <= 4 ? max : Math.ceil(max / 4) * 4
  const ticks = max <= 4 ? Array.from({ length: max + 1 }, (_, i) => i) : [0, 1, 2, 3, 4].map((i) => (i * niceMax) / 4)

  const innerW = W - PAD.l - PAD.r
  const innerH = H - PAD.t - PAD.b
  const step = innerW / Math.max(1, buckets.length)
  const bw = Math.min(26, step * 0.7)
  const y = (v: number) => PAD.t + innerH - (v / niceMax) * innerH
  const labelEvery = Math.max(1, Math.ceil(buckets.length / 10))

  const active = hover !== null ? buckets[hover] : null

  if (!buckets.length || buckets.every((b) => b.total === 0)) {
    return <p className="flex h-[190px] items-center justify-center text-[12px] text-[#9aa1aa]">Sem agendamentos neste período.</p>
  }

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="h-auto w-full" onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="#eceeea" strokeWidth={1} />
            <text x={PAD.l - 6} y={y(t)} textAnchor="end" dominantBaseline="central" fontSize={9} fill="#9aa1aa">{t}</text>
          </g>
        ))}
        {buckets.map((b, i) => {
          const x = PAD.l + i * step + (step - bw) / 2
          let acc = 0
          return (
            <g key={b.key} onMouseEnter={() => setHover(i)} onClick={() => setHover(i)} style={{ cursor: 'pointer' }}>
              <title>{`${b.title}: ${b.total}`}</title>
              <rect x={PAD.l + i * step} y={PAD.t} width={step} height={innerH} fill={hover === i ? '#f3f5f4' : 'transparent'} />
              {STACK.map((st) => {
                const v = b.byStatus[st]
                if (!v) return null
                const top = y(acc + v)
                const h = y(acc) - top
                acc += v
                return (
                  <rect
                    key={st}
                    x={x}
                    y={top}
                    width={bw}
                    height={h}
                    fill={STATUS_COLOR[st]}
                    stroke="#fff"
                    strokeWidth={0.8}
                    rx={1.5}
                    style={{ transformBox: 'fill-box', transformOrigin: '50% 100%', animation: `seals-grow .5s ${Math.min(i * 12, 300)}ms cubic-bezier(.4,0,.2,1) both` }}
                  />
                )
              })}
              {i % labelEvery === 0 && (
                <text x={PAD.l + i * step + step / 2} y={H - 6} textAnchor="middle" fontSize={9} fill="#9aa1aa">{b.label}</text>
              )}
            </g>
          )
        })}
      </svg>

      <div className="mt-2 flex min-h-[38px] flex-col justify-between gap-2 sm:flex-row sm:items-center" aria-live="polite">
        <p className="text-[11px] text-[#5d6a77]">
          {active ? (
            <>
              <strong className="font-semibold text-[#26384a]">{active.title}</strong> · {active.total} {active.total === 1 ? 'agendamento' : 'agendamentos'}
              {STACK.filter((st) => active.byStatus[st]).map((st) => ` · ${active.byStatus[st]} ${PLURAL[st]}`)}
            </>
          ) : (
            <span className="text-[#9aa1aa]">Passe o mouse (ou toque) numa barra para ver os números.</span>
          )}
        </p>
        <ul className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-[#838c97]">
          {STACK.map((st) => (
            <li key={st} className="flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ backgroundColor: STATUS_COLOR[st] }} aria-hidden />{st === 'Realizada' ? 'Realizados' : st === 'Agendada' ? 'Agendados' : st === 'Reagendada' ? 'Reagendados' : 'Cancelados'}</li>
          ))}
        </ul>
      </div>
    </div>
  )
}
