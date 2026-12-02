import Link from 'next/link'
import { Check, HeartPulse, Pill, ShieldCheck, Sparkles } from 'lucide-react'

export function AuthLayout({
  children,
  mode = 'login',
}: {
  children: React.ReactNode
  mode?: 'login' | 'signup'
}) {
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
            <h1>{mode === 'signup' ? '飲み忘れのない、\n健やかな毎日へ。' : '毎日の服薬を、\nもっと安心に。'}</h1>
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
          {children}
        </div>
      </section>
    </main>
  )
}
