import type { Metadata } from 'next'
import { AuthView } from '@/components/care/auth-view'

export const metadata: Metadata = { title: '新規登録' }

export default function SignupPage() {
  return <AuthView mode="signup" />
}
