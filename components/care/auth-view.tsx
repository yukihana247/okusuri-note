'use client'

import { useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowRight, Check, Eye, EyeOff, HeartPulse, Pill, ShieldCheck, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { createClient } from '@/lib/supabase/client'

type AuthMode = 'login' | 'signup'

export function AuthView({ mode }: { mode: AuthMode }) {
  const router = useRouter()
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [remember, setRemember] = useState(true)
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [confirmationSent, setConfirmationSent] = useState(false)

  const isSignup = mode === 'signup'

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    if (isSignup && !acceptedTerms) {
      setError('利用規約とプライバシーポリシーに同意してください。')
      return
    }

    setPending(true)
    const supabase = createClient()

    if (isSignup) {
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo:
            process.env.NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL ??
            `${window.location.origin}/auth/callback`,
          data: { full_name: fullName.trim() },
        },
      })

      setPending(false)
      if (signUpError) {
        const detail = signUpError.message.toLowerCase()
        setError(
          detail.includes('password')
            ? 'パスワードは8文字以上で設定してください。'
            : 'アカウントを作成できませんでした。入力内容をご確認ください。',
        )
        return
      }
      if (data.session) {
        router.replace('/dashboard')
        router.refresh()
        return
      }
      setConfirmationSent(true)
      return
    }

    const { error: loginError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    })
    setPending(false)
    if (loginError) {
      const detail = loginError.message.toLowerCase()
      if (detail.includes('not confirmed') || detail.includes('email_not_confirmed')) {
        setError('メールアドレスの確認が完了していません。受信メールのリンクをご確認ください。')
      } else if (detail.includes('rate limit') || detail.includes('too many')) {
        setError('試行回数が上限に達しました。少し時間をおいてからお試しください。')
      } else if (detail.includes('invalid login credentials')) {
        setError('メールアドレスまたはパスワードが正しくありません。')
      } else {
        setError('ログインできませんでした。時間をおいて再度お試しください。')
      }
      return
    }
    router.replace('/dashboard')
    router.refresh()
  }

  return (
    <main className="auth-layout">
      <section className="auth-story" aria-label="おくすりノートについて">
        <div className="auth-story-inner">
          <Link className="brand-lockup brand-lockup-light" href="/login" aria-label="おくすりノート ホーム">
            <span className="brand-mark"><Pill aria-hidden="true" /></span>
            <span><strong>おくすりノート</strong><small>MEDICATION CARE</small></span>
          </Link>
          <div className="story-copy">
            <span className="eyebrow eyebrow-light"><Sparkles aria-hidden="true" /> YOUR DAILY CARE COMPANION</span>
            <h1>{isSignup ? '飲み忘れのない、\n健やかな毎日へ。' : '毎日の服薬を、\nもっと安心に。'}</h1>
            <p>飲む予定も、残りの数も。あなたの毎日に寄り添う服薬ノートです。</p>
          </div>
          <div className="medication-art" aria-hidden="true">
            <div className="art-orbit art-orbit-one" />
            <div className="art-orbit art-orbit-two" />
            <div className="art-sun"><HeartPulse /></div>
            <div className="art-pill art-pill-one"><span /></div>
            <div className="art-pill art-pill-two"><span /></div>
            <div className="art-leaf art-leaf-one" />
            <div className="art-leaf art-leaf-two" />
            <div className="art-dot art-dot-one" />
            <div className="art-dot art-dot-two" />
          </div>
          <div className="story-points">
            <div><span className="story-point-icon"><Check /></span><span><strong>毎日の予定を、ひと目で</strong><small>今日の服薬をやさしくお知らせ</small></span></div>
            <div><span className="story-point-icon"><ShieldCheck /></span><span><strong>残量まで、しっかり管理</strong><small>記録と一緒に自動で更新</small></span></div>
          </div>
          <p className="auth-footnote">あなたの健康を、あなたのペースで。</p>
        </div>
      </section>

      <section className="auth-panel">
        <div className="auth-panel-inner">
          <div className="auth-mobile-brand">
            <span className="brand-mark"><Pill aria-hidden="true" /></span>
            <strong>おくすりノート</strong>
          </div>
          {confirmationSent ? (
            <div className="auth-success">
              <span className="success-mark"><Check aria-hidden="true" /></span>
              <span className="eyebrow">ACCOUNT CREATED</span>
              <h2>確認メールをお送りしました</h2>
              <p>{email} 宛てのメールに記載されたリンクを開くと、登録が完了します。</p>
              <Link href="/login" className="text-link">ログイン画面へ戻る <ArrowRight aria-hidden="true" /></Link>
            </div>
          ) : (
            <>
              <div className="auth-heading">
                <span className="eyebrow">{isSignup ? 'GET STARTED' : 'WELCOME BACK'}</span>
                <h2>{isSignup ? '今日からはじめましょう' : 'おかえりなさい'}</h2>
                <p>{isSignup ? 'アカウントを作成して、服薬管理をはじめましょう。' : 'ログインして、今日のお薬を確認しましょう。'}</p>
              </div>

              <form className="auth-form" onSubmit={handleSubmit}>
                <FieldGroup>
                  {isSignup && (
                    <Field>
                      <FieldLabel htmlFor="full-name">お名前</FieldLabel>
                      <Input id="full-name" autoComplete="name" placeholder="山田 花子" value={fullName} onChange={(event) => setFullName(event.target.value)} required maxLength={80} />
                    </Field>
                  )}
                  <Field>
                    <FieldLabel htmlFor="email">メールアドレス</FieldLabel>
                    <Input id="email" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(event) => setEmail(event.target.value)} required />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="password">パスワード</FieldLabel>
                    <div className="password-control">
                      <Input id="password" type={showPassword ? 'text' : 'password'} autoComplete={isSignup ? 'new-password' : 'current-password'} placeholder={isSignup ? '8文字以上' : 'パスワードを入力'} value={password} onChange={(event) => setPassword(event.target.value)} required minLength={8} />
                      <button className="password-toggle" type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'パスワードを隠す' : 'パスワードを表示'}>
                        {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                      </button>
                    </div>
                    {isSignup && <FieldDescription>8文字以上の安全なパスワードを設定してください。</FieldDescription>}
                  </Field>
                </FieldGroup>

                {!isSignup ? (
                  <Field orientation="horizontal" className="remember-field">
                    <Checkbox id="remember" checked={remember} onCheckedChange={(checked) => setRemember(checked === true)} />
                    <FieldLabel htmlFor="remember">この端末でログイン状態を保持する</FieldLabel>
                  </Field>
                ) : (
                  <Field orientation="horizontal" className="remember-field">
                    <Checkbox id="terms" checked={acceptedTerms} onCheckedChange={(checked) => setAcceptedTerms(checked === true)} />
                    <FieldLabel htmlFor="terms">利用規約とプライバシーポリシーに同意する</FieldLabel>
                  </Field>
                )}

                {error && <p className="form-message form-message-error" role="alert">{error}</p>}
                <Button type="submit" disabled={pending} className="auth-submit">
                  {pending ? '処理中…' : isSignup ? '無料ではじめる' : 'ログイン'}
                  {!pending && <ArrowRight data-icon="inline-end" aria-hidden="true" />}
                </Button>
              </form>

              <p className="auth-switch">
                {isSignup ? 'すでにアカウントをお持ちですか？' : 'はじめてご利用の方はこちら'}{' '}
                <Link href={isSignup ? '/login' : '/signup'}>{isSignup ? 'ログイン' : '新規登録'}</Link>
              </p>
              <div className="auth-security"><ShieldCheck aria-hidden="true" /> データは安全に保護されます</div>
            </>
          )}
        </div>
      </section>
    </main>
  )
}
