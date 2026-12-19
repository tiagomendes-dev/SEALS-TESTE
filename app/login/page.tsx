import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { LoginForm } from '@/components/login-form'
import { getSession } from '@/lib/server/auth'

export const metadata: Metadata = {
  title: 'Entrar · Equipe SEALS',
}

export const dynamic = 'force-dynamic'

export default async function Page() {
  if (await getSession()) redirect('/')
  return <LoginForm />
}
