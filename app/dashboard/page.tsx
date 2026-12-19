import type { Metadata } from 'next'
import { DashboardUnderConstruction } from '@/components/dashboard-under-construction'
import { StatsDashboard } from '@/components/stats-dashboard'
import { publicUser, requireUser } from '@/lib/server/auth'

export const metadata: Metadata = {
  title: 'Dashboard · Equipe SEALS',
}

export const dynamic = 'force-dynamic'

export default async function Page() {
  const user = publicUser(await requireUser())
  // Para voltar à tela "EM CONSTRUÇÃO", defina DASHBOARD_EM_CONSTRUCAO=1 nas variáveis do site.
  if (process.env.DASHBOARD_EM_CONSTRUCAO === '1') return <DashboardUnderConstruction user={user} />
  return <StatsDashboard user={user} />
}
