'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { CalendarDays, ClipboardCheck, HeartPulse, History, LayoutDashboard, LogOut, Menu, Pill, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { createClient } from '@/lib/supabase/client'
import { cn } from '@/lib/utils'

const navigation = [
  { href: '/dashboard', label: 'ホーム', icon: LayoutDashboard },
  { href: '/medicines', label: 'お薬一覧', icon: Pill },
  { href: '/records', label: '服薬記録', icon: ClipboardCheck },
  { href: '/history', label: '服薬履歴', icon: History },
]

const pageTitles: Record<string, { title: string; eyebrow: string }> = {
  '/dashboard': { title: '今日の服薬', eyebrow: 'YOUR DAILY OVERVIEW' },
  '/medicines': { title: 'お薬一覧', eyebrow: 'YOUR MEDICATIONS' },
  '/records': { title: '服薬記録', eyebrow: 'DAILY CHECK-IN' },
  '/history': { title: '服薬履歴', eyebrow: 'YOUR HISTORY' },
}

export function AppShell({
  children,
  displayName,
  email,
}: {
  children: React.ReactNode
  displayName: string
  email: string
}) {
  const pathname = usePathname()
  const router = useRouter()
  const [menuOpen, setMenuOpen] = useState(false)
  const currentPage = pageTitles[pathname] ?? pageTitles['/dashboard']
  const today = new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', month: 'long', day: 'numeric', weekday: 'short' }).format(new Date())

  async function signOut() {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.replace('/login')
    router.refresh()
  }

  return (
    <div className="app-shell">
      {menuOpen && <button className="mobile-scrim" aria-label="メニューを閉じる" onClick={() => setMenuOpen(false)} />}
      <aside className={cn('sidebar', menuOpen && 'sidebar-open')}>
        <Link href="/dashboard" className="brand-lockup sidebar-brand" onClick={() => setMenuOpen(false)}>
          <span className="brand-mark"><Pill aria-hidden="true" /></span>
          <span><strong>おくすりノート</strong><small>MEDICATION CARE</small></span>
        </Link>

        <div className="sidebar-section-label">MENU</div>
        <nav aria-label="メインメニュー" className="sidebar-nav">
          {navigation.map(({ href, label, icon: Icon }) => {
            const active = pathname === href
            return (
              <Link key={href} href={href} onClick={() => setMenuOpen(false)} className={cn('nav-link', active && 'nav-link-active')} aria-current={active ? 'page' : undefined}>
                <Icon aria-hidden="true" />
                <span>{label}</span>
                {active && <span className="nav-active-dot" aria-hidden="true" />}
              </Link>
            )
          })}
        </nav>

        <div className="sidebar-support">
          <span className="support-icon"><HeartPulse aria-hidden="true" /></span>
          <strong>自分のペースで大丈夫</strong>
          <p>ひとつずつ、今日のケアを続けていきましょう。</p>
        </div>

        <div className="sidebar-account">
          <div className="avatar-circle" aria-hidden="true">{displayName.slice(0, 1) || 'あ'}</div>
          <div className="account-copy"><strong>{displayName}</strong><span>{email}</span></div>
          <Button variant="ghost" size="icon-sm" className="signout-button" onClick={signOut} aria-label="ログアウト">
            <LogOut aria-hidden="true" />
          </Button>
        </div>
      </aside>

      <div className="app-main">
        <header className="topbar">
          <div className="topbar-leading">
            <Button variant="ghost" size="icon" className="mobile-menu-button" onClick={() => setMenuOpen((open) => !open)} aria-label={menuOpen ? 'メニューを閉じる' : 'メニューを開く'}>
              {menuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
            </Button>
            <div>
              <span className="eyebrow topbar-eyebrow">{currentPage.eyebrow}</span>
              <h1>{currentPage.title}</h1>
            </div>
          </div>
          <div className="topbar-date"><CalendarDays aria-hidden="true" /><span>{today}</span></div>
        </header>
        <main className="page-content">{children}</main>
        <footer className="app-footer">おくすりノート <span>·</span> 毎日のケアを、あなたらしく。</footer>
      </div>
    </div>
  )
}
