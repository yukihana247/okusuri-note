'use client'

import type { ComponentType, ReactNode } from 'react'
import { AlertCircle, ArrowRight, CircleCheck, Pill } from 'lucide-react'
import Link from 'next/link'
import { Button, buttonVariants } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'

export function PageIntro({
  eyebrow,
  description,
  action,
}: {
  eyebrow: string
  description: string
  action?: ReactNode
}) {
  return (
    <div className="page-intro">
      <div>
        <span className="eyebrow">{eyebrow}</span>
        <p>{description}</p>
      </div>
      {action}
    </div>
  )
}

export function LoadingState({ label = '読み込み中' }: { label?: string }) {
  return (
    <div className="loading-state" role="status" aria-live="polite">
      <span className="loading-spinner" aria-hidden="true" />
      <span>{label}…</span>
    </div>
  )
}

export function ErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="error-state" role="alert">
      <AlertCircle aria-hidden="true" />
      <div><strong>データを読み込めませんでした</strong><p>通信状態を確認して、もう一度お試しください。</p></div>
      <Button variant="outline" size="sm" onClick={onRetry}>再読み込み</Button>
    </div>
  )
}

export function EmptyState({
  title,
  description,
  action,
  icon: Icon = Pill,
}: {
  title: string
  description: string
  action?: { href?: string; label: string; onClick?: () => void }
  icon?: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>
}) {
  return (
    <div className="empty-state">
      <span className="empty-state-icon"><Icon aria-hidden={true} /></span>
      <strong>{title}</strong>
      <p>{description}</p>
      {action?.onClick ? <Button className="empty-state-action" onClick={action.onClick}>{action.label}<ArrowRight data-icon="inline-end" aria-hidden="true" /></Button> : action?.href ? <Link className={buttonVariants({ className: 'empty-state-action' })} href={action.href}>{action.label}<ArrowRight data-icon="inline-end" aria-hidden="true" /></Link> : null}
    </div>
  )
}

export function StockMeter({ current, initial, threshold }: { current: number; initial: number; threshold: number }) {
  const percent = initial > 0 ? Math.min(100, Math.round((current / initial) * 100)) : 0
  const low = current <= threshold
  return (
    <div className="stock-meter">
      <div className="stock-meter-label"><span>残り {current} 錠</span><span>{low ? '補充の目安' : `目安 ${threshold} 錠`}</span></div>
      <Progress value={percent} aria-label={`お薬の残量 ${percent}%`} className={low ? 'stock-progress stock-progress-low' : 'stock-progress'} />
    </div>
  )
}

export function StatusMessage({ children, tone = 'success' }: { children: ReactNode; tone?: 'success' | 'error' }) {
  return (
    <div className={`status-message status-message-${tone}`} role={tone === 'error' ? 'alert' : 'status'} aria-live="polite">
      {tone === 'success' ? <CircleCheck aria-hidden="true" /> : <AlertCircle aria-hidden="true" />}
      <span>{children}</span>
    </div>
  )
}
