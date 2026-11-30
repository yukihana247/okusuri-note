import type { Metadata } from 'next'
import { RecordsView } from '@/components/care/records-view'

export const metadata: Metadata = { title: '服薬記録' }

export default function RecordsPage() {
  return <RecordsView />
}
