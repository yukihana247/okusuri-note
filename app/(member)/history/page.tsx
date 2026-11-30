import type { Metadata } from 'next'
import { HistoryView } from '@/components/care/history-view'

export const metadata: Metadata = { title: '服薬履歴' }

export default function HistoryPage() {
  return <HistoryView />
}
