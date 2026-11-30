import type { Metadata } from 'next'
import { AuthView } from '@/components/care/auth-view'

export const metadata: Metadata = { title: 'ログイン' }

export default function LoginPage() {
  return <AuthView mode="login" />
}
