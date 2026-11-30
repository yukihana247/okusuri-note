'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { CalendarDays, Check, ChevronLeft, ChevronRight, Clock3, Pill, RotateCcw } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { ErrorState, EmptyState, LoadingState, PageIntro, StatusMessage } from '@/components/care/shared-ui'
import { getCareDataSyncErrorMessage, getCareErrorMessage, isValidUuidString, useMedicationLogs, useMedicines, useRefreshCareData } from '@/components/care/use-care-data'
import { useTokyoClock } from '@/components/care/use-tokyo-clock'
import { addDays, dateLabel, timeLabel } from '@/lib/care/dates'
import { buildDoseEntries, createDoseLogMap, doseEntryKey, formatAdherenceRate, summarizeDoseEntries } from '@/lib/care/schedule-stats'
import type { DoseEntry } from '@/lib/care/types'
import { createClient } from '@/lib/supabase/client'

type PendingMedicationAction =
  | { kind: 'skip'; entry: DoseEntry }
  | { kind: 'undo-skipped'; entry: DoseEntry; logId: string }

export function RecordsView() {
  const { now, today } = useTokyoClock()
  const [selectedDate, setSelectedDate] = useState(today)
  const previousToday = useRef(today)
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [busyKeys, setBusyKeys] = useState<Set<string>>(() => new Set())
  const busyKeysRef = useRef(new Set<string>())
  const [pendingAction, setPendingAction] = useState<PendingMedicationAction | null>(null)
  const [message, setMessage] = useState('')
  const [messageTone, setMessageTone] = useState<'success' | 'error'>('success')
  const medicineQuery = useMedicines()
  const { medicines, error: medicineError, isLoading: medicinesLoading } = medicineQuery
  const logQuery = useMedicationLogs(selectedDate, selectedDate)
  const { logs, error: logsError, isLoading: logsLoading } = logQuery
  const refreshCareData = useRefreshCareData()

  useEffect(() => {
    if (selectedDate === previousToday.current) setSelectedDate(today)
    previousToday.current = today
  }, [selectedDate, today])

  const logMap = useMemo(() => createDoseLogMap(logs), [logs])
  const entries = useMemo(() => buildDoseEntries(medicines, selectedDate, selectedDate, logMap)
    .sort((a, b) => a.schedule.time.localeCompare(b.schedule.time)), [medicines, selectedDate, logMap])
  const summary = summarizeDoseEntries(entries, now)
  const doneCount = summary.taken

  function beginDoseAction(key: string) {
    if (busyKeysRef.current.has(key)) return false
    busyKeysRef.current.add(key)
    setBusyKeys(new Set(busyKeysRef.current))
    return true
  }

  function endDoseAction(key: string) {
    busyKeysRef.current.delete(key)
    setBusyKeys(new Set(busyKeysRef.current))
  }

  function requestSkip(entry: DoseEntry) {
    if (!busyKeysRef.current.has(doseEntryKey(entry))) setPendingAction({ kind: 'skip', entry })
  }

  function requestSkippedUndo(entry: DoseEntry, logId: string) {
    if (!busyKeysRef.current.has(doseEntryKey(entry))) setPendingAction({ kind: 'undo-skipped', entry, logId })
  }

  async function recordDose(entry: DoseEntry) {
    const key = doseEntryKey(entry)
    if (!beginDoseAction(key)) return
    setMessage('')
    try {
      const supabase = createClient()
      let recordId: unknown = null
      let recordError: unknown = null
      try {
        const result = await supabase.rpc('record_medication', {
          p_medicine_id: entry.medicine.medicine_id,
          p_schedule_key: entry.schedule.key,
          p_scheduled_date: entry.date,
          p_scheduled_time: entry.schedule.time,
          p_quantity: entry.schedule.quantity,
          p_note: notes[key]?.trim() ?? '',
        })
        recordId = result.data
        recordError = result.error
      } catch (error) {
        recordError = error
      }

      const hasRecordError = recordError !== null && recordError !== undefined
      const recordConfirmed = !hasRecordError && isValidUuidString(recordId)
      if (!recordConfirmed) {
        try {
          await refreshCareData({ logRange: { from: selectedDate, to: selectedDate }, allLogRanges: true, refreshMedicines: true })
        } catch (syncError) {
          setMessage(getCareDataSyncErrorMessage(syncError))
          setMessageTone('error')
          return
        }
        const failureMessage = hasRecordError
          ? getCareErrorMessage(recordError)
          : 'RPCから有効なUUID形式の記録IDが返されませんでした。'
        setMessage(`${failureMessage} 最新の薬情報と服薬記録を再取得しました。成功扱いにはしていません。`)
        setMessageTone('error')
        return
      }

      try {
        await refreshCareData({ logRange: { from: selectedDate, to: selectedDate }, allLogRanges: true, refreshMedicines: true })
      } catch (syncError) {
        setMessage(getCareDataSyncErrorMessage(syncError, 'confirmed'))
        setMessageTone('error')
        return
      }
      setMessage(`${entry.medicine.medicine_name}を記録しました。`)
      setMessageTone('success')
    } catch (error) {
      setMessage(getCareErrorMessage(error))
      setMessageTone('error')
    } finally {
      endDoseAction(key)
    }
  }

  async function skipDose(entry: DoseEntry) {
    const key = doseEntryKey(entry)
    if (!beginDoseAction(key)) return
    setMessage('')
    try {
      const supabase = createClient()
      let skipId: unknown = null
      let skipError: unknown = null
      try {
        const result = await supabase.rpc('skip_medication', {
          p_medicine_id: entry.medicine.medicine_id,
          p_schedule_key: entry.schedule.key,
          p_scheduled_date: entry.date,
          p_scheduled_time: entry.schedule.time,
          p_quantity: entry.schedule.quantity,
        })
        skipId = result.data
        skipError = result.error
      } catch (error) {
        skipError = error
      }

      const hasSkipError = skipError !== null && skipError !== undefined
      const skipConfirmed = !hasSkipError && isValidUuidString(skipId)
      if (!skipConfirmed) {
        try {
          await refreshCareData({ logRange: { from: selectedDate, to: selectedDate }, allLogRanges: true, refreshMedicines: true })
        } catch (syncError) {
          setMessage(getCareDataSyncErrorMessage(syncError))
          setMessageTone('error')
          return
        }
        const failureMessage = hasSkipError
          ? getCareErrorMessage(skipError)
          : 'RPCから有効なUUID形式の休薬記録IDが返されませんでした。'
        setMessage(`${failureMessage} 最新の薬情報と服薬記録を再取得しました。成功扱いにはしていません。`)
        setMessageTone('error')
        return
      }

      try {
        await refreshCareData({ logRange: { from: selectedDate, to: selectedDate }, allLogRanges: true })
      } catch (syncError) {
        setMessage(getCareDataSyncErrorMessage(syncError, 'confirmed'))
        setMessageTone('error')
        return
      }
      setMessage(`${entry.medicine.medicine_name}を休薬として記録しました。`)
      setMessageTone('success')
    } catch (error) {
      setMessage(getCareErrorMessage(error))
      setMessageTone('error')
    } finally {
      endDoseAction(key)
    }
  }

  async function undoDose(entry: DoseEntry, logId: string) {
    const key = doseEntryKey(entry)
    if (!beginDoseAction(key)) return
    setMessage('')
    try {
      const supabase = createClient()
      let undoResult: unknown = null
      let undoError: unknown = null
      try {
        const result = await supabase.rpc('undo_medication', { p_medication_log_id: logId })
        undoResult = result.data
        undoError = result.error
      } catch (error) {
        undoError = error
      }

      const hasUndoError = undoError !== null && undoError !== undefined
      if (hasUndoError || undoResult !== true) {
        const operationStatus = hasUndoError ? 'unknown' : undoResult === false ? 'not-confirmed' : 'unknown'
        try {
          await refreshCareData({ logRange: { from: selectedDate, to: selectedDate }, allLogRanges: true, refreshMedicines: true })
        } catch (syncError) {
          setMessage(getCareDataSyncErrorMessage(syncError, operationStatus))
          setMessageTone('error')
          return
        }
        const failureMessage = hasUndoError
          ? getCareErrorMessage(undoError)
          : undoResult === false
            ? '記録が見つからないため、取り消せませんでした。'
            : 'RPCからtrueが返されず、取り消し結果を確認できませんでした。'
        setMessage(`${failureMessage} 最新の薬情報と服薬記録を再取得しました。取り消しは成功扱いにしていません。`)
        setMessageTone('error')
        return
      }

      try {
        await refreshCareData({
          logRange: { from: selectedDate, to: selectedDate },
          allLogRanges: true,
          refreshMedicines: entry.log?.status === 'taken',
        })
      } catch (syncError) {
        setMessage(getCareDataSyncErrorMessage(syncError, 'confirmed'))
        setMessageTone('error')
        return
      }
      setMessage(entry.log?.status === 'skipped'
        ? `${entry.medicine.medicine_name}の休薬記録を取り消しました。`
        : `${entry.medicine.medicine_name}の記録を取り消しました。`)
      setMessageTone('success')
    } catch (error) {
      setMessage(getCareErrorMessage(error))
      setMessageTone('error')
    } finally {
      endDoseAction(key)
    }
  }

  async function confirmPendingAction() {
    const action = pendingAction
    setPendingAction(null)
    if (!action) return
    if (action.kind === 'skip') {
      await skipDose(action.entry)
      return
    }
    await undoDose(action.entry, action.logId)
  }

  function changeDate(amount: number) {
    const next = addDays(selectedDate, amount)
    if (next <= today) setSelectedDate(next)
  }

  if (medicinesLoading || logsLoading) return <LoadingState label="服薬予定を読み込んでいます" />
  if (medicineError || logsError) return <ErrorState onRetry={() => { void medicineQuery.mutate(); void logQuery.mutate() }} />

  return (
    <div className="care-page records-page">
      <PageIntro eyebrow="DAILY CHECK-IN" description="予定どおりに服用できたら、記録ボタンを押してください。" />
      {message && <StatusMessage tone={messageTone}>{message}</StatusMessage>}

      <Card className="date-selector-card"><CardContent className="date-selector-content">
        <div className="date-selector-copy"><span className="date-selector-icon"><CalendarDays aria-hidden="true" /></span><div><span className="eyebrow">SELECT A DAY</span><strong>{dateLabel(selectedDate, { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' })}</strong></div></div>
        <div className="date-selector-controls">
          <Button variant="outline" size="icon" aria-label="前の日" onClick={() => changeDate(-1)}><ChevronLeft aria-hidden="true" /></Button>
          <Field className="date-input-field"><FieldLabel htmlFor="record-date" className="sr-only">記録する日付</FieldLabel><Input id="record-date" type="date" value={selectedDate} max={today} onChange={(event) => event.target.value && event.target.value <= today && setSelectedDate(event.target.value)} /></Field>
          <Button variant="outline" size="icon" aria-label="次の日" disabled={selectedDate >= today} onClick={() => changeDate(1)}><ChevronRight aria-hidden="true" /></Button>
        </div>
      </CardContent></Card>

      <section className="record-summary-row" aria-label="選択日の進捗">
        <div className="record-summary-copy"><span className="eyebrow">YOUR CHECK-IN</span><h2>{selectedDate === today ? '今日の服薬予定' : `${dateLabel(selectedDate, { month: 'long', day: 'numeric' })}の服薬予定`}</h2><p>{entries.length ? `予定 ${summary.planned} 回 ・服薬済み ${doneCount} 回 ・休薬 ${summary.skipped} 回 ・未記録 ${summary.unrecorded} 回 ・対象 ${summary.eligible} 回` : 'この日に服薬予定はありません'}</p></div>
        <div className="record-progress-wrap"><div className="record-progress-label"><span>服薬実施率</span><strong>{formatAdherenceRate(summary.adherence)}</strong></div><div className="welcome-progress-bar" role={summary.eligible > 0 ? 'progressbar' : undefined} aria-label={summary.eligible > 0 ? '選択日の服薬実施率' : undefined} aria-valuenow={summary.adherence ?? undefined} aria-valuemin={0} aria-valuemax={100} aria-hidden={summary.eligible === 0 || undefined}><span style={{ width: `${summary.adherence ?? 0}%` }} /></div></div>
      </section>

      {entries.length === 0 ? (
        medicines.length ? <Card className="empty-card"><CardContent><EmptyState title="この日の服薬予定はありません" description="お薬一覧から毎日の服薬時間を設定できます。" icon={CalendarDays} /></CardContent></Card> : <Card className="empty-card"><CardContent><EmptyState title="まずはお薬を登録しましょう" description="お薬と服薬時間を登録すると、ここに毎日の予定が表示されます。" action={{ href: '/medicines', label: 'お薬を登録' }} /></CardContent></Card>
      ) : (
        <section className="record-dose-list" aria-label="服薬予定一覧">
          {entries.map((entry) => {
            const key = doseEntryKey(entry)
            const log = logMap.get(key)
            const busy = busyKeys.has(key)
            const noStock = entry.medicine.current_stock < entry.schedule.quantity
            return (
              <Card className={`record-dose-card ${log ? log.status === 'skipped' ? 'record-dose-skipped' : 'record-dose-complete' : ''}`} key={key}>
                <CardContent className="record-dose-content">
                  <div className="record-dose-time"><span><Clock3 aria-hidden="true" />{timeLabel(entry.schedule.time)}</span><i aria-hidden="true" /></div>
                  <div className="record-dose-details"><div className="record-dose-title"><span className="medicine-icon-box"><Pill aria-hidden="true" /></span><div><h3>{entry.medicine.medicine_name}</h3><p>{entry.schedule.label} <span>·</span> {entry.schedule.quantity}錠</p></div></div>
                    {log?.note && <p className="record-note-readonly">「{log.note}」</p>}
                    {!log && <Field className="record-note-field"><FieldLabel htmlFor={`note-${key}`}>メモ（任意）</FieldLabel><Input id={`note-${key}`} value={notes[key] ?? ''} onChange={(event) => setNotes((current) => ({ ...current, [key]: event.target.value }))} maxLength={500} placeholder="服用時のメモ" /></Field>}
                  </div>
                  <div className="record-dose-action">
                    {log ? log.status === 'skipped' ? <><Badge className="skipped-badge">休薬</Badge><Button variant="ghost" size="sm" className="undo-link" disabled={busy} onClick={() => requestSkippedUndo(entry, log.medication_log_id)}><RotateCcw aria-hidden="true" />取り消す</Button></> : <><Badge className="taken-badge"><Check data-icon="inline-start" aria-hidden="true" />服薬済み</Badge><Button variant="ghost" size="sm" className="undo-link" disabled={busy} onClick={() => void undoDose(entry, log.medication_log_id)}><RotateCcw aria-hidden="true" />取り消す</Button></> : <>
                      {!noStock && <Button disabled={busy} onClick={() => void recordDose(entry)}>{busy ? '処理中…' : '服薬を記録'}<Check data-icon="inline-end" aria-hidden="true" /></Button>}
                      {noStock && <Badge variant="outline" className="empty-stock-badge">残量不足</Badge>}
                      <Button variant="ghost" size="sm" className="undo-link" disabled={busy} onClick={() => requestSkip(entry)}>休薬登録</Button>
                    </>}
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </section>
      )}
      <AlertDialog open={pendingAction !== null} onOpenChange={(open) => { if (!open) setPendingAction(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{pendingAction?.kind === 'undo-skipped' ? '休薬記録を取り消しますか？' : '休薬として登録しますか？'}</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingAction && `${pendingAction.entry.medicine.medicine_name}・${timeLabel(pendingAction.entry.schedule.time)}の予定を${pendingAction.kind === 'skip' ? '休薬として登録' : '取り消し'}ます。残量は変更されません。`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>キャンセル</AlertDialogCancel>
            <AlertDialogAction onClick={() => void confirmPendingAction()}>{pendingAction?.kind === 'undo-skipped' ? '休薬を取り消す' : '休薬を登録'}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
