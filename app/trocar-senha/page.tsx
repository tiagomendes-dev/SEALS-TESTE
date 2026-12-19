import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { ChangePasswordForm } from '@/components/change-password-form'
import { getSession } from '@/lib/server/auth'

export const metadata: Metadata = {
  title: 'Nova senha · Equipe SEALS',
}

export const dynamic = 'force-dynamic'

export default async function Page() {
  const s = await getSession()
  if (!s) redirect('/login')
  if (s.master) redirect('/')
  return <ChangePasswordForm nome={s.nome} first={s.mustChange} />
}
