import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { ResetPasswordView } from '@/components/care/reset-password-view'
import { createClient } from '@/lib/supabase/server'
import {
  PASSWORD_RECOVERY_COOKIE,
  passwordRecoveryCookieValue,
} from '@/lib/supabase/password-recovery'

export const metadata: Metadata = { title: '新しいパスワードを設定' }

export default async function ResetPasswordPage() {
  const cookieStore = await cookies()
  const recoveryCookie = cookieStore.get(PASSWORD_RECOVERY_COOKIE)?.value
  if (!recoveryCookie) {
    redirect('/forgot-password?error=invalid')
  }

  const supabase = await createClient()
  const { data: { user }, error } = await supabase.auth.getUser()
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims()
  const sessionId = claimsData?.claims.session_id
  if (
    error
    || !user
    || claimsError
    || typeof sessionId !== 'string'
    || recoveryCookie !== passwordRecoveryCookieValue(sessionId)
  ) {
    redirect('/forgot-password?error=invalid')
  }

  return <ResetPasswordView />
}
