import type { Metadata } from 'next'
import { ForgotPasswordView } from '@/components/care/forgot-password-view'

export const metadata: Metadata = { title: 'パスワードの再設定' }

export default async function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
  const { error } = await searchParams
  return <ForgotPasswordView linkError={error === 'link' || error === 'invalid'} />
}
