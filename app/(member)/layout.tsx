import { redirect } from 'next/navigation'
import { AppShell } from '@/components/care/app-shell'
import { CareDataProvider } from '@/components/care/data-provider'
import { createClient } from '@/lib/supabase/server'

export default async function MemberLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: customer } = await supabase
    .from('customers')
    .select('customer_name, customer_email')
    .eq('customer_id', user.id)
    .maybeSingle()

  const displayName = customer?.customer_name || user.user_metadata?.full_name || 'ユーザー'
  const email = customer?.customer_email || user.email || ''

  return (
    <CareDataProvider value={{ userId: user.id, displayName, email }}>
      <AppShell displayName={displayName} email={email}>{children}</AppShell>
    </CareDataProvider>
  )
}
