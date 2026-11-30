import Link from 'next/link'

export default function AuthErrorPage() {
  return (
    <main className="auth-error-page">
      <div className="auth-error-card">
        <span className="eyebrow">AUTHENTICATION</span>
        <h1>確認リンクを開けませんでした</h1>
        <p>リンクの有効期限が切れている可能性があります。もう一度ログインするか、登録をやり直してください。</p>
        <Link className="auth-error-link" href="/login">ログイン画面へ</Link>
      </div>
    </main>
  )
}
