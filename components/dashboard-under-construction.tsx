'use client'

import { ChartPie, Construction, Handshake, CalendarDays, CircleX } from 'lucide-react'
import { useAgenda } from '@/lib/use-agenda'
import type { SessionUser } from '@/lib/types'
import { SiteHeader } from './site-header'

const previews = [
  { Icon: CalendarDays, label: 'Agendamentos' },
  { Icon: Handshake, label: 'Fechamentos' },
  { Icon: CircleX, label: 'Cancelamentos' },
]

/**
 * Tela provisória do Dashboard (previsto para 2027).
 * O dashboard completo continua em components/stats-dashboard.tsx — para reativar,
 * basta voltar app/dashboard/page.tsx a renderizar <StatsDashboard />.
 */
export function DashboardUnderConstruction({ user }: { user: SessionUser }) {
  const { sync, syncedAt, refresh } = useAgenda()

  return (
    <div className="min-h-screen bg-[#f3f2ee] text-[#202b3b]">
      <SiteHeader current="dashboard" user={user} sync={sync} syncedAt={syncedAt} onRefresh={() => refresh(false)} />

      <main className="mx-auto max-w-[1380px] px-4 py-6 pb-24 md:px-8 md:py-9 md:pb-9">
        <div className="mb-8">
          <h1 className="text-[28px] font-bold tracking-[-1px] text-[#1c2d3d] md:text-[32px]">Dashboard</h1>
          <p className="mt-1 text-[13px] text-[#7d847f]">Resultado dos agendamentos da equipe e de cada corretor.</p>
        </div>

        <section className="relative overflow-hidden rounded-[20px] border border-[#e4e4df] bg-[#fcfcfa]" aria-labelledby="em-construcao">
          {/* Faixa de obra */}
          <div
            aria-hidden
            className="relative h-3 w-full"
            style={{ backgroundImage: 'repeating-linear-gradient(-45deg, #e9b949 0 14px, #1c2d3d 14px 28px)' }}
          />

          {/* Pré-visualização desfocada do que vem por aí */}
          <div aria-hidden className="pointer-events-none absolute inset-x-0 top-3 bottom-3 select-none opacity-[0.55] blur-[7px]">
            <div className="grid grid-cols-3 gap-4 p-6 md:p-10">
              {previews.map(({ Icon, label }) => (
                <div key={label} className="flex items-center gap-3 rounded-xl border border-[#e4e4df] bg-white p-4">
                  <span className="flex size-9 items-center justify-center rounded-full bg-[#edf3f5] text-[#315b71]"><Icon size={17} /></span>
                  <div><p className="text-[11px] font-medium text-[#858b87]">{label}</p><p className="text-[21px] font-bold text-[#1c2d3d]">00</p></div>
                </div>
              ))}
              <div className="col-span-3 grid grid-cols-2 gap-4">
                <div className="flex h-[220px] items-center justify-center rounded-[14px] border border-[#e4e4df] bg-white"><div className="size-32 rounded-full border-[22px] border-[#547c99] border-r-[#55a17e] border-b-[#e2c27c]" /></div>
                <div className="flex h-[220px] items-end gap-3 rounded-[14px] border border-[#e4e4df] bg-white p-6">
                  {[40, 70, 55, 90, 65, 80].map((h, i) => <div key={i} className="flex-1 rounded-t-md bg-[#c9dbe4]" style={{ height: `${h}%` }} />)}
                </div>
              </div>
            </div>
          </div>
          <div aria-hidden className="absolute inset-x-0 top-3 bottom-3 bg-gradient-to-b from-[#fcfcfa]/70 via-[#fcfcfa]/85 to-[#fcfcfa]" />

          {/* Conteúdo */}
          <div className="relative flex min-h-[460px] flex-col items-center justify-center px-6 py-16 text-center">
            <span className="relative mb-6 flex size-[76px] items-center justify-center rounded-full bg-[#173b55] text-white shadow-[0_10px_30px_rgba(23,59,85,0.25)]">
              <span className="absolute inset-0 animate-ping rounded-full bg-[#173b55]/20 [animation-duration:2.6s]" aria-hidden />
              <Construction size={34} strokeWidth={1.8} className="relative" />
            </span>

            <span className="mb-4 inline-flex items-center gap-2 rounded-full border border-[#efdca8] bg-[#fdf6e1] px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#8a6a22]">
              <ChartPie size={12} /> Novidade em breve
            </span>

            <h2 id="em-construcao" className="text-[34px] font-extrabold uppercase leading-none tracking-[0.06em] text-[#173b55] sm:text-[48px]">
              Em construção
            </h2>
            <p className="mt-4 max-w-[480px] text-[14px] leading-relaxed text-[#6f7c88]">
              Estamos preparando um dashboard completo com os resultados da equipe e de cada corretor. Chega em <strong className="font-semibold text-[#173b55]">2027</strong>.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
              {['Visitas por situação', 'Fechamentos', 'Desempenho por corretor'].map((t) => (
                <span key={t} className="rounded-full border border-[#e4e4df] bg-white px-3 py-1.5 text-[11px] font-medium text-[#7c8692]">{t}</span>
              ))}
            </div>
          </div>

          <div
            aria-hidden
            className="relative h-3 w-full"
            style={{ backgroundImage: 'repeating-linear-gradient(-45deg, #e9b949 0 14px, #1c2d3d 14px 28px)' }}
          />
        </section>
      </main>
    </div>
  )
}
