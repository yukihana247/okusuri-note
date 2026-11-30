import type { Metadata } from 'next'
import { MedicinesView } from '@/components/care/medicines-view'

export const metadata: Metadata = { title: 'お薬一覧' }

export default function MedicinesPage() {
  return <MedicinesView />
}
