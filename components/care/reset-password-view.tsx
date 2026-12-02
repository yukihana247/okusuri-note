'use client'

import { useState, type FormEvent } from 'react'
import Link from 'next/link'
import { ArrowRight, Check, Eye, EyeOff, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { AuthLayout } from '@/components/care/auth-layout'

export function ResetPasswordView() {
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [completed, setCompleted] = useState(false)
  const [sessionWarning, setSessionWarning] = useState('')

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')

    if (password.length < 8) {
      setError('パスワードは8文字以上で入力してください。')
      return
    }
    if (password !== confirmPassword) {
      setError('確認用パスワードが一致しません。')
      return
    }

    setPending(true)
    try {
      const response = await fetch('/auth/reset-password/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      })
      const result = await response.json() as { success?: boolean; updated?: boolean; error?: string }

      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          window.location.assign('/forgot-password?error=invalid')
          return
        }
        if (result.updated) {
          setSessionWarning(result.error ?? 'パスワードは更新されました。ログイン画面からログインし直してください。')
          setCompleted(true)
          return
        }
        setError(result.error ?? 'パスワードを更新できませんでした。再度お試しください。')
        return
      }

      if (!result.success) {
        setError('パスワードの更新結果を確認できませんでした。画面を開き直して再度お試しください。')
        return
      }
      setCompleted(true)
    } catch {
      setError('通信に失敗しました。接続を確認して、もう一度お試しください。')
    } finally {
      setPending(false)
    }
  }

  return (
    <AuthLayout>
      {completed ? (
        <div className="auth-success">
          <span className="success-mark"><Check aria-hidden="true" /></span>
          <span className="eyebrow">PASSWORD UPDATED</span>
          <h2>パスワードを再設定しました</h2>
          <p>新しいパスワードでログインしてください。</p>
          {sessionWarning && <p className="form-message form-message-error" role="alert">{sessionWarning}</p>}
          <Link href="/login" className="text-link">ログイン画面へ戻る <ArrowRight aria-hidden="true" /></Link>
        </div>
      ) : (
        <>
          <div className="auth-heading">
            <span className="eyebrow">CHOOSE A NEW PASSWORD</span>
            <h2>新しいパスワードを設定</h2>
            <p>新しいパスワードを入力してください。8文字以上で設定できます。</p>
          </div>

          <form className="auth-form" onSubmit={handleSubmit}>
            <Field>
              <FieldLabel htmlFor="new-password">新しいパスワード</FieldLabel>
              <div className="password-control">
                <Input
                  id="new-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="8文字以上"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                  minLength={8}
                />
                <button className="password-toggle" type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'パスワードを隠す' : 'パスワードを表示'}>
                  {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                </button>
              </div>
            </Field>
            <Field>
              <FieldLabel htmlFor="confirm-password">新しいパスワード（確認）</FieldLabel>
              <div className="password-control">
                <Input
                  id="confirm-password"
                  type={showConfirmPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="もう一度入力"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  required
                  minLength={8}
                />
                <button className="password-toggle" type="button" onClick={() => setShowConfirmPassword((value) => !value)} aria-label={showConfirmPassword ? '確認用パスワードを隠す' : '確認用パスワードを表示'}>
                  {showConfirmPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                </button>
              </div>
            </Field>
            {error && <p className="form-message form-message-error" role="alert">{error}</p>}
            <Button type="submit" disabled={pending} className="auth-submit">
              {pending ? '更新中…' : 'パスワードを再設定する'}
              {!pending && <ArrowRight data-icon="inline-end" aria-hidden="true" />}
            </Button>
          </form>
          <div className="auth-security"><ShieldCheck aria-hidden="true" /> メールの再設定リンクからのみ変更できます</div>
        </>
      )}
    </AuthLayout>
  )
}
