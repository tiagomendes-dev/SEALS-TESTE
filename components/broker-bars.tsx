'use client'

import { useMemo, useState } from 'react'
import type { Counts } from '@/lib/stats'

type Metric = { id: string; label: string; color: string; get: (c: Counts) => number }

const METRICS: Metric[] = [
  { id: 'total', label: 'Agendamentos', color: '#547c99', get: (c) => c.total },
  { id: 'done', label: 'Realizados', color: '#55a17e', get: (c) => c.byStatus.Realizada },
  { id: 'closings', label: 'Fechamentos', color: '#2f7a62', get: (c) => c.closingsDone },
  { id: 'canceled', label: 'Cancelados', color: '#d9805f', get: (c) => c.byStatus.Cancelada },
]

/** Ranking horizontal por corretor, com a métrica escolhida. Clicar numa linha mostra só o cartão daquele corretor. */
export function BrokerBars({ rows, selected, onSelect }: { rows: { name: string; counts: Counts }[]; selected: string | null; onSelect: (name: string | null) => void }) {
  const [metricId, setMetricId] = useState('closings')
  const metric = METRICS.find((m) => m.id === metricId) ?? METRICS[0]

  const sorted = useMemo(
    () => rows.map((r) => ({ name: r.name, value: metric.get(r.counts) })).sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, 'pt-BR')),
    [rows, metric],
  )
  const max = Math.max(1, ...sorted.map((r) => r.value))

  return (
    <div>
      <div role="group" aria-label="Métrica do ranking" className="mb-4 flex flex-wrap gap-1 rounded-xl bg-[#f4f5f3] p-1">
        {METRICS.map((m) => (
          <button key={m.id} onClick={() => setMetricId(m.id)} aria-pressed={metricId === m.id} className={`h-7 rounded-lg px-2.5 text-[10px] font-semibold transition ${metricId === m.id ? 'bg-white text-[#173b55] shadow-sm' : 'text-[#6f7c88] hover:bg-white/60'}`}>
            {m.label}
          </button>
        ))}
      </div>
      <ul className="max-h-[340px] space-y-1 overflow-y-auto pr-1">
        {sorted.map((r) => (
          <li key={r.name}>
            <button
              onClick={() => onSelect(selected === r.name ? null : r.name)}
              aria-pressed={selected === r.name}
              title={selected === r.name ? 'Mostrar todos os corretores' : `Ver só ${r.name}`}
              className={`group flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left transition hover:bg-[#f7f8f6] ${selected === r.name ? 'bg-[#eef3f1] ring-1 ring-[#c9ddd4]' : ''}`}
            >
              <span className="w-[92px] shrink-0 truncate text-[11px] font-medium text-[#4b5b6a]">{r.name}</span>
              <span className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-[#f1f3f2]">
                <span className="block h-full rounded-full" style={{ width: `${(r.value / max) * 100}%`, backgroundColor: metric.color, transition: 'width .5s cubic-bezier(.4,0,.2,1)' }} />
              </span>
              <span className="w-7 shrink-0 text-right text-[12px] font-bold tabular-nums text-[#26384a]">{r.value}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
