'use client'

import { useMemo, useState } from 'react'
import { AlertTriangle, Clock3, MoreHorizontal, Plus, Search, Trash2, Edit3, Pill } from 'lucide-react'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { MedicineFormDialog } from '@/components/care/medicine-form-dialog'
import { ErrorState, EmptyState, LoadingState, PageIntro, StatusMessage, StockMeter } from '@/components/care/shared-ui'
import { getCareErrorMessage, useMedicines } from '@/components/care/use-care-data'
import { timeLabel } from '@/lib/care/dates'
import { createClient } from '@/lib/supabase/client'
import type { Medicine } from '@/lib/care/types'

export function MedicinesView() {
  const { medicines, error, isLoading, mutate } = useMedicines()
  const [search, setSearch] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Medicine | null>(null)
  const [deleting, setDeleting] = useState<Medicine | null>(null)
  const [deletePending, setDeletePending] = useState(false)
  const [message, setMessage] = useState('')
  const [messageTone, setMessageTone] = useState<'success' | 'error'>('success')

  const filtered = useMemo(() => medicines.filter((medicine) =>
    `${medicine.medicine_name} ${medicine.description}`.toLowerCase().includes(search.trim().toLowerCase()),
  ), [medicines, search])
  const lowCount = medicines.filter((medicine) => medicine.current_stock <= medicine.low_stock_threshold).length

  function openCreate() {
    setEditing(null)
    setFormOpen(true)
  }

  function openEdit(medicine: Medicine) {
    setEditing(medicine)
    setFormOpen(true)
  }

  async function deleteMedicine() {
    if (!deleting) return
    setDeletePending(true)
    const supabase = createClient()
    const { error: deleteError } = await supabase.rpc('delete_medicine', { p_medicine_id: deleting.medicine_id })
    setDeletePending(false)
    if (deleteError) {
      setMessage(getCareErrorMessage(deleteError))
      setMessageTone('error')
      setDeleting(null)
      return
    }
    setMessage(`${deleting.medicine_name}を削除しました。`)
    setMessageTone('success')
    setDeleting(null)
    await mutate()
  }

  if (isLoading) return <LoadingState label="お薬を読み込んでいます" />
  if (error) return <ErrorState onRetry={() => void mutate()} />

  return (
    <div className="care-page medicines-page">
      <PageIntro eyebrow="YOUR MEDICINE CABINET" description="お薬の情報、服薬時間、残量をまとめて管理できます。" action={<Button onClick={openCreate}><Plus data-icon="inline-start" aria-hidden="true" />お薬を追加</Button>} />
      {message && <StatusMessage tone={messageTone}>{message}</StatusMessage>}

      <section className="medicine-summary-row" aria-label="お薬の概要">
        <Card className="medicine-summary-card"><CardContent><span className="summary-small-icon"><Pill aria-hidden="true" /></span><div><span>登録中のお薬</span><strong>{medicines.length}<small> 種類</small></strong></div></CardContent></Card>
        <Card className={`medicine-summary-card ${lowCount ? 'medicine-summary-warning' : ''}`}><CardContent><span className="summary-small-icon"><AlertTriangle aria-hidden="true" /></span><div><span>補充の目安</span><strong>{lowCount}<small> 種類</small></strong></div></CardContent></Card>
        <div className="medicine-summary-note"><span className="summary-note-icon"><Clock3 aria-hidden="true" /></span><p><strong>服薬時間はいつでも変更できます。</strong><br />予定を更新すると、次回の記録から反映されます。</p></div>
      </section>

      <div className="medicine-toolbar">
        <div><span className="eyebrow">MEDICATION LIST</span><h2>登録したお薬 <span>{medicines.length}</span></h2></div>
        <label className="search-field"><Search aria-hidden="true" /><span className="sr-only">お薬を検索</span><Input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="お薬を検索" /></label>
      </div>

      {medicines.length === 0 ? (
        <Card className="empty-card"><CardContent><EmptyState title="お薬を登録しましょう" description="お薬の名前と服薬時間を追加すると、毎日の予定や残量をまとめて管理できます。" action={{ label: '最初のお薬を登録', onClick: openCreate }} /></CardContent></Card>
      ) : filtered.length === 0 ? (
        <Card className="empty-card"><CardContent><EmptyState title="一致するお薬がありません" description="別の名前で検索するか、検索語を消して一覧に戻ってください。" icon={Search} /></CardContent></Card>
      ) : (
        <section className="medicine-grid" aria-label="登録済みのお薬">
          {filtered.map((medicine) => (
            <Card className="medicine-card" key={medicine.medicine_id}>
              <CardContent className="medicine-card-content">
                <div className="medicine-card-heading">
                  <span className="medicine-icon-box"><Pill aria-hidden="true" /></span>
                  <div className="medicine-title"><h3>{medicine.medicine_name}</h3><p>{medicine.description || 'メモはありません'}</p></div>
                  <Button variant="ghost" size="icon-sm" className="medicine-edit-button" onClick={() => openEdit(medicine)} aria-label={`${medicine.medicine_name}を編集`}><Edit3 aria-hidden="true" /></Button>
                  <Button variant="ghost" size="icon-sm" className="medicine-delete-button" onClick={() => setDeleting(medicine)} aria-label={`${medicine.medicine_name}を削除`}><Trash2 aria-hidden="true" /></Button>
                </div>
                <div className="medicine-schedules">
                  {medicine.dosage_schedule.map((schedule) => <span className="schedule-chip" key={schedule.key}><Clock3 aria-hidden="true" /><strong>{timeLabel(schedule.time)}</strong><span>{schedule.label} ・ {schedule.quantity}錠</span></span>)}
                </div>
                <div className="medicine-stock-block">
                  <div className="medicine-stock-title"><strong>お薬の残量</strong>{medicine.current_stock <= medicine.low_stock_threshold && <Badge variant="outline" className="low-stock-badge"><AlertTriangle data-icon="inline-start" aria-hidden="true" />補充の目安</Badge>}</div>
                  <StockMeter current={medicine.current_stock} initial={medicine.initial_stock} threshold={medicine.low_stock_threshold} />
                  <p className="medicine-stock-meta">開始時 {medicine.initial_stock} 錠 <span>·</span> 1日の予定 {medicine.dosage_schedule.reduce((sum, item) => sum + item.quantity, 0)} 錠</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </section>
      )}

      <AlertDialog open={!!deleting} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>お薬を削除しますか？</AlertDialogTitle><AlertDialogDescription>{deleting?.medicine_name}の服薬予定と記録も削除されます。この操作は取り消せません。</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel disabled={deletePending}>キャンセル</AlertDialogCancel><AlertDialogAction disabled={deletePending} className="delete-confirm-button" onClick={(event) => { event.preventDefault(); void deleteMedicine() }}>{deletePending ? '削除中…' : '削除する'}</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {formOpen && <MedicineFormDialog medicine={editing} onClose={() => setFormOpen(false)} onSaved={async () => { await mutate(); setMessage(editing ? 'お薬の情報を更新しました。' : 'お薬を登録しました。'); setMessageTone('success') }} />}
    </div>
  )
}
