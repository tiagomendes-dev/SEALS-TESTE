import { AppointmentDashboard } from '@/components/appointment-dashboard'
import { canUseAgenda } from '@/lib/permissions'
import { publicUser, requireUser } from '@/lib/server/auth'

export const dynamic = 'force-dynamic'

export default async function Page({ searchParams }: { searchParams: Promise<{ data?: string }> }) {
  const session = await requireUser(canUseAgenda) // coordenador não usa a agenda: vai para o dashboard
  const { data } = await searchParams
  return <AppointmentDashboard user={publicUser(session)} initialDate={data && /^\d{4}-\d{2}-\d{2}$/.test(data) ? data : ''} />
}
