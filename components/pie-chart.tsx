'use client'

import { useEffect, useState } from 'react'

export type Slice = { label: string; value: number; color: string }

const R = 38
const STROKE = 16
const C = 2 * Math.PI * R

/**
 * Rosca em SVG com animação de entrada, transição suave quando os números mudam e destaque ao passar o mouse
 * (ou focar na legenda). A legenda com números fica ao lado (PieLegend), então o gráfico nunca é a única fonte da informação.
 */
export function PieChart({
  slices,
  size = 160,
  label,
  active = null,
  onActive,
}: {
  slices: Slice[]
  size?: number
  label: string
  active?: string | null
  onActive?: (label: string | null) => void
}) {
  const total = slices.reduce((sum, s) => sum + s.value, 0)
  const visible = slices.filter((s) => s.value > 0).length

  // Começa "vazio" e cresce na primeira pintura.
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const id = requestAnimationFrame(() => setReady(true))
    return () => cancelAnimationFrame(id)
  }, [])

  let offset = 0
  const arcs = slices.map((s) => {
    const share = total ? s.value / total : 0
    const gap = visible > 1 && s.value > 0 ? 0.9 : 0
    const len = ready ? Math.max(0, share * C - gap) : 0
    const arc = { ...s, len, start: offset, pct: Math.round(share * 100) }
    offset += share * C
    return arc
  })

  const shown = active ? slices.find((s) => s.label === active) : null

  return (
    <svg viewBox="0 0 100 100" width={size} height={size} role="img" aria-label={label} className="shrink-0">
      <circle cx={50} cy={50} r={R} fill="none" stroke="#f1f3f2" strokeWidth={STROKE} />
      {total > 0 && (
        <g transform="rotate(-90 50 50)">
          {arcs.map((a) => (
            <circle
              key={a.label}
              cx={50}
              cy={50}
              r={R}
              fill="none"
              stroke={a.color}
              strokeWidth={active === a.label ? STROKE + 3 : STROKE}
              strokeDasharray={`${a.len} ${C - a.len}`}
              strokeDashoffset={-a.start}
              opacity={active && active !== a.label ? 0.35 : 1}
              style={{ transition: 'stroke-dasharray .6s cubic-bezier(.4,0,.2,1), stroke-dashoffset .6s cubic-bezier(.4,0,.2,1), stroke-width .15s, opacity .15s', pointerEvents: a.value > 0 ? 'stroke' : 'none' }}
              onMouseEnter={() => onActive?.(a.label)}
              onMouseLeave={() => onActive?.(null)}
            >
              <title>{`${a.label}: ${a.value} (${a.pct}%)`}</title>
            </circle>
          ))}
        </g>
      )}
      <text x={50} y={total ? 49 : 52} textAnchor="middle" dominantBaseline="central" fontSize={total ? 17 : 8} fontWeight={700} fill="#1c2d3d" style={{ fontVariantNumeric: 'tabular-nums' }}>
        {total ? (shown ? shown.value : total) : 'Sem dados'}
      </text>
      {total > 0 && (
        <text x={50} y={62} textAnchor="middle" fontSize={5.5} fill="#8a959f">
          {shown ? `${Math.round((shown.value / total) * 100)}%` : 'total'}
        </text>
      )}
    </svg>
  )
}

export function PieLegend({
  slices,
  compact = false,
  active = null,
  onActive,
}: {
  slices: Slice[]
  compact?: boolean
  active?: string | null
  onActive?: (label: string | null) => void
}) {
  const total = slices.reduce((sum, s) => sum + s.value, 0)
  return (
    <ul className={`min-w-0 flex-1 ${compact ? 'space-y-0.5' : 'space-y-1'}`}>
      {slices.map((s) => (
        <li
          key={s.label}
          tabIndex={0}
          onMouseEnter={() => onActive?.(s.label)}
          onMouseLeave={() => onActive?.(null)}
          onFocus={() => onActive?.(s.label)}
          onBlur={() => onActive?.(null)}
          className={`flex items-center gap-2.5 rounded-lg px-2 text-[12px] outline-none transition focus-visible:ring-2 focus-visible:ring-[#173b55]/30 ${compact ? 'py-1' : 'py-1.5'} ${active === s.label ? 'bg-[#f1f4f3]' : ''} ${active && active !== s.label ? 'opacity-50' : ''}`}
        >
          <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: s.color }} aria-hidden />
          <span className="min-w-0 flex-1 truncate text-[#5d6a77]">{s.label}</span>
          <span className="font-bold tabular-nums text-[#26384a]">{s.value}</span>
          <span className="w-9 text-right text-[10px] tabular-nums text-[#9aa1aa]">{total ? `${Math.round((s.value / total) * 100)}%` : '–'}</span>
        </li>
      ))}
    </ul>
  )
}
