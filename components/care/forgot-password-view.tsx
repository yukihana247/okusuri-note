'use client'

import { useState, type FormEvent } from 'react'
import Link from 'next/link'
import { ArrowRight, Check, Mail, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { AuthLayout } from '@/components/care/auth-layout'
import { createClient } from '@/lib/supabase/client'

export function ForgotPasswordView({ linkError }: { linkError: boolean }) {
  const [email, setEmail] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setPending(true)

    try {
      const supabase = createClient()
      const { error: requestError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/auth/callback?next=%2Fauth%2Freset-password`,
      })

      if (requestError) {
        const detail = requestError.message.toLowerCase()
        setError(
          detail.includes('rate limit')
            || detail.includes('too many')
            || detail.includes('security purposes')
            ? '送信回数が上限に達しました。少し時間をおいてから再度お試しください。'
            : '再設定メールを送信できませんでした。通信状態を確認して、もう一度お試しください。',
        )
        return
      }

      setSent(true)
    } catch {
      setError('通信に失敗しました。接続を確認して、もう一度お試しください。')
    } finally {
      setPending(false)
    }
  }

  return (
    <AuthLayout>
      {sent ? (
        <div className="auth-success">
          <span className="success-mark"><Check aria-hidden="true" /></span>
          <span className="eyebrow">CHECK YOUR EMAIL</span>
          <h2>メールをご確認ください</h2>
          <p>登録済みの場合、パスワード再設定用のメールをお送りしました。メールが届かない場合は、迷惑メールフォルダもご確認ください。</p>
          <p className="auth-email-destination">{email.trim()}</p>
          <Link href="/login" className="text-link">ログイン画面へ戻る <ArrowRight aria-hidden="true" /></Link>
        </div>
      ) : (
        <>
          <div className="auth-heading">
            <span className="eyebrow">PASSWORD RECOVERY</span>
            <h2>パスワードの再設定</h2>
            <p>登録したメールアドレスを入力してください。パスワード再設定用のリンクをお送りします。</p>
          </div>

          {linkError && (
            <p className="form-message form-message-error" role="alert">
              リンクが無効、または有効期限が切れています。メールアドレスを入力して再設定メールを再送信してください。
            </p>
          )}

          <form className="auth-form" onSubmit={handleSubmit}>
            <Field>
              <FieldLabel htmlFor="recovery-email">メールアドレス</FieldLabel>
              <Input
                id="recovery-email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
                maxLength={254}
              />
            </Field>
            {error && <p className="form-message form-message-error" role="alert">{error}</p>}
            <Button type="submit" disabled={pending} className="auth-submit">
              {pending ? '送信中…' : '再設定メールを送信する'}
              {!pending && <Mail data-icon="inline-end" aria-hidden="true" />}
            </Button>
          </form>

          <p className="auth-switch">
            <Link href="/login">ログイン画面へ戻る</Link>
          </p>
          <div className="auth-security"><ShieldCheck aria-hidden="true" /> 登録状況にかかわらず同じ案内を表示します</div>
        </>
      )}
    </AuthLayout>
  )
}
