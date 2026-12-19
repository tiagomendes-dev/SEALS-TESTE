import type { Metadata } from 'next'
import { TeamManager } from '@/components/team-manager'
import { canManageTeam } from '@/lib/permissions'
import { publicUser, requireUser } from '@/lib/server/auth'

export const metadata: Metadata = {
  title: 'Equipe · Equipe SEALS',
}

export const dynamic = 'force-dynamic'

export default async function Page() {
  return <TeamManager user={publicUser(await requireUser(canManageTeam))} />
}
