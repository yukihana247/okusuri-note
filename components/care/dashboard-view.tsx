'use client'

import { useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Check, ChevronRight, Clock3, Pill, RotateCcw, Sparkles } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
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
import { useCareSession } from '@/components/care/data-provider'
import { ErrorState, LoadingState, PageIntro, StatusMessage, StockMeter } from '@/components/care/shared-ui'
import { getCareDataSyncErrorMessage, getCareErrorMessage, isValidUuidString, useMedicationLogs, useMedicines, useRefreshCareData } from '@/components/care/use-care-data'
import { useTokyoClock } from '@/components/care/use-tokyo-clock'
import { addDays, currentWeekKeys, dateLabel, isScheduleDueTokyo, monthStart, timeLabel } from '@/lib/care/dates'
import { buildDoseEntries, buildHistoryDoseEntries, createDoseLogMap, doseEntryKey, formatAdherenceRate, summarizeDoseEntries } from '@/lib/care/schedule-stats'
import type { DoseEntry, Medicine } from '@/lib/care/types'
import { createClient } from '@/lib/supabase/client'

type PendingMedicationAction =
  | { kind: 'skip'; entry: DoseEntry }
  | { kind: 'undo-skipped'; entry: DoseEntry; logId: string }

export function DashboardView() {
  const { displayName, userId } = useCareSession()
  const { now, today } = useTokyoClock()
  const logsFrom = addDays(today, -34)
  const medicineQuery = useMedicines()
  const { medicines, error: medicineError, isLoading: medicinesLoading } = medicineQuery
  const logQuery = useMedicationLogs(logsFrom, today)
  const { logs, error: logsError, isLoading: logsLoading } = logQuery
  const refreshCareData = useRefreshCareData()
  const [busyKeys, setBusyKeys] = useState<Set<string>>(() => new Set())
  const busyKeysRef = useRef(new Set<string>())
  const [pendingAction, setPendingAction] = useState<PendingMedicationAction | null>(null)
  const [message, setMessage] = useState('')
  const [messageTone, setMessageTone] = useState<'success' | 'error'>('success')

  const logMap = useMemo(() => createDoseLogMap(logs), [logs])
  const todayEntries = useMemo(() => buildDoseEntries(medicines, today, today, logMap)
    .sort((a, b) => a.schedule.time.localeCompare(b.schedule.time)), [medicines, today, logMap])
  const todayStats = summarizeDoseEntries(todayEntries, now)
  const doneToday = todayStats.taken
  const todayUnrecorded = todayStats.unrecorded
  const monthEntries = buildHistoryDoseEntries(medicines, monthStart(today), today, logs)
  const monthStats = summarizeDoseEntries(monthEntries, now)
  const week = currentWeekKeys(today)
  const weekStart = week[0]
  const weekEntries = buildHistoryDoseEntries(medicines, weekStart, today, logs)
  const weekStats = summarizeDoseEntries(weekEntries, now)
  const weekEntriesByDay = new Map<string, typeof weekEntries>()
  weekEntries.forEach((entry) => weekEntriesByDay.set(entry.date, [...(weekEntriesByDay.get(entry.date) ?? []), entry]))
  const weekSummary = week.map((day) => {
    const entries = day <= today ? weekEntriesByDay.get(day) ?? [] : []
    return { day, ...summarizeDoseEntries(entries, now) }
  })
  const missedEntries = todayEntries.filter((entry) =>
    !entry.log && isScheduleDueTokyo(entry.date, entry.schedule.time, now),
  )
  const lowStock = medicines.filter((medicine) => medicine.current_stock <= medicine.low_stock_threshold)
  const firstName = displayName.split(/[\s　]/)[0] || 'あなた'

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
          p_note: '',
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
          await refreshCareData({ logRange: { from: logsFrom, to: today }, allLogRanges: true, refreshMedicines: true })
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
        await refreshCareData({ logRange: { from: logsFrom, to: today }, allLogRanges: true, refreshMedicines: true })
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
          await refreshCareData({ logRange: { from: logsFrom, to: today }, allLogRanges: true, refreshMedicines: true })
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
        await refreshCareData({ logRange: { from: logsFrom, to: today }, allLogRanges: true })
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
          await refreshCareData({ logRange: { from: logsFrom, to: today }, allLogRanges: true, refreshMedicines: true })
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
          logRange: { from: logsFrom, to: today },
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

  if (medicinesLoading || logsLoading) return <LoadingState label="今日の予定を準備しています" />
  if (medicineError || logsError) return <ErrorState onRetry={() => { void medicineQuery.mutate(); void logQuery.mutate() }} />

  return (
    <div className="care-page dashboard-page">
      <section className="welcome-card">
        <div className="welcome-copy">
          <span className="eyebrow welcome-eyebrow"><Sparkles aria-hidden="true" /> {dateLabel(today, { month: 'long', day: 'numeric', weekday: 'long' })}</span>
          <h2>{firstName}さん、今日も自分のペースで。</h2>
          <p>今日の服薬予定を確認して、できた分を記録しましょう。</p>
          <div className="welcome-progress">
            <div><span>今日の服薬実施率</span><strong>{todayStats.eligible === 0 ? '対象なし' : <>{doneToday}<small> / {todayStats.eligible} 対象</small></>}</strong></div>
            <div className="welcome-progress-bar" role={todayStats.eligible > 0 ? 'progressbar' : undefined} aria-label={todayStats.eligible > 0 ? '今日の服薬実施率' : undefined} aria-valuenow={todayStats.adherence ?? undefined} aria-valuemin={0} aria-valuemax={100} aria-hidden={todayStats.eligible === 0 || undefined}>
              <span style={{ width: `${todayStats.adherence ?? 0}%` }} />
            </div>
            <div className="dashboard-state-counts" aria-label={`予定 ${todayStats.planned} 回、服薬済み ${todayStats.taken} 回、休薬 ${todayStats.skipped} 回、未記録予定 ${todayUnrecorded} 回、対象 ${todayStats.eligible} 回、服薬実施率 ${formatAdherenceRate(todayStats.adherence)}。未記録予定には予定時刻前のものも含みます`}>
              <span>休薬 {todayStats.skipped}</span><span>未記録予定 {todayUnrecorded}（時刻前を含む）</span>
            </div>
          </div>
        </div>
        <div className="welcome-illustration" aria-hidden="true">
          <div className="welcome-illustration-orbit" />
          <div className="welcome-illustration-circle"><Pill /></div>
          <span className="floating-check floating-check-one"><Check /></span>
          <span className="floating-check floating-check-two"><Check /></span>
          <span className="floating-leaf" />
        </div>
      </section>

      <PageIntro eyebrow="TODAY AT A GLANCE" description="いつものケアを、ひとつずつ。" />

      {message && <StatusMessage tone={messageTone}>{message}</StatusMessage>}
      {missedEntries.length > 0 && (
        <section className="missed-alert" role="status" aria-live="polite" aria-label="飲み忘れアラート">
          <div><strong>予定時刻を過ぎた未記録の予定</strong><span>{missedEntries.length} 件</span></div>
          <ul>{missedEntries.map((entry) => <li key={doseEntryKey(entry)}>{entry.medicine.medicine_name} ・ {timeLabel(entry.schedule.time)}</li>)}</ul>
        </section>
      )}

      <section className="overview-grid" aria-label="服薬状況の概要">
        <Card className="stat-card stat-card-main"><CardContent className="stat-card-content">
          <span className="stat-icon stat-icon-green"><Check aria-hidden="true" /></span>
          <div><span className="stat-label">今日の服薬済み</span><strong>{doneToday}<small> 回</small></strong><p>休薬 {todayStats.skipped} 回 ・ 未記録予定 {todayUnrecorded} 回</p></div>
        </CardContent></Card>
        <Card className="stat-card"><CardContent className="stat-card-content">
          <span className="stat-icon stat-icon-blue"><Pill aria-hidden="true" /></span>
          <div><span className="stat-label">登録中のお薬</span><strong>{medicines.length}<small> 種類</small></strong><p>毎日の予定をまとめて管理</p></div>
        </CardContent></Card>
        <Card className="stat-card"><CardContent className="stat-card-content">
          <span className="stat-icon stat-icon-peach"><Clock3 aria-hidden="true" /></span>
          <div><span className="stat-label">今月の服薬実施率</span><strong>{monthStats.adherence === null ? '対象なし' : <>{monthStats.adherence}<small>%</small></>}</strong><p>服薬済み {monthStats.taken} 回 ・ 休薬 {monthStats.skipped} 回</p></div>
        </CardContent></Card>
      </section>

      <div className="dashboard-columns">
        <section className="dashboard-primary">
          <Card className="content-card">
            <CardHeader className="section-card-header">
              <div><span className="eyebrow">DAILY SCHEDULE</span><CardTitle>今日の予定</CardTitle></div>
              <Link className="subtle-link" href="/records">記録画面へ <ChevronRight aria-hidden="true" /></Link>
            </CardHeader>
            <CardContent className="today-list-card-content">
              {todayEntries.length === 0 ? (
                <div className="empty-inline"><span className="empty-inline-icon"><Pill aria-hidden="true" /></span><div><strong>まだお薬が登録されていません</strong><p>お薬と服薬時間を登録すると、今日の予定に表示されます。</p></div><Link href="/medicines" className={buttonVariants({ variant: 'outline', size: 'sm' })}>お薬を登録</Link></div>
              ) : (
                <div className="today-dose-list">
                  {todayEntries.map((entry) => {
                    const log = logMap.get(doseEntryKey(entry))
                    const isBusy = busyKeys.has(doseEntryKey(entry))
                    return (
                      <div className={`today-dose-item ${log?.status === 'taken' ? 'today-dose-done' : log?.status === 'skipped' ? 'today-dose-skipped' : ''}`} key={doseEntryKey(entry)}>
                        <div className="dose-time"><span>{timeLabel(entry.schedule.time)}</span><i aria-hidden="true" /></div>
                        <div className="dose-detail"><strong>{entry.medicine.medicine_name}</strong><span>{entry.schedule.label} ・ {entry.schedule.quantity}錠</span></div>
                        {log ? (
                          log.status === 'skipped' ? (
                            <div className="dose-completed-actions"><Badge className="skipped-badge">休薬</Badge><Button variant="ghost" size="sm" className="undo-link" disabled={isBusy} onClick={() => requestSkippedUndo(entry, log.medication_log_id)}><RotateCcw aria-hidden="true" />取り消す</Button></div>
                          ) : (
                            <div className="dose-completed-actions"><Badge className="taken-badge"><Check data-icon="inline-start" aria-hidden="true" />服薬済み</Badge><Button variant="ghost" size="sm" className="undo-link" disabled={isBusy} onClick={() => void undoDose(entry, log.medication_log_id)}><RotateCcw aria-hidden="true" />取り消す</Button></div>
                          )
                        ) : (
                          <div className="dose-completed-actions">
                            {entry.medicine.current_stock < entry.schedule.quantity ? (
                              <Badge variant="outline" className="empty-stock-badge">残量不足</Badge>
                            ) : (
                              <Button variant="outline" size="sm" className="dose-record-button" disabled={isBusy} onClick={() => void recordDose(entry)}>{isBusy ? '処理中…' : '記録する'}<Check data-icon="inline-end" aria-hidden="true" /></Button>
                            )}
                            <Button variant="ghost" size="sm" className="undo-link" disabled={isBusy} onClick={() => requestSkip(entry)}>休薬登録</Button>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="content-card week-card">
            <CardHeader className="section-card-header"><div><span className="eyebrow">THIS WEEK</span><CardTitle>今週の記録</CardTitle></div><span className="week-subtitle">週初〜今日 ・実施率 {formatAdherenceRate(weekStats.adherence)}</span></CardHeader>
            <CardContent><div className="week-strip" role="list" aria-label="今週の服薬記録">
              {weekSummary.map((item) => {
                const currentDay = item.day === today
                const isFuture = item.day > today
                const complete = item.eligible > 0 && item.taken === item.eligible
                const skippedOnly = item.planned > 0 && item.taken === 0 && item.skipped === item.planned
                const dotClass = complete ? 'week-dot week-dot-complete' : skippedOnly ? 'week-dot week-dot-skipped' : item.taken > 0 ? 'week-dot week-dot-partial' : 'week-dot'
                const dayStatus = `服薬済み ${item.taken} 回、休薬 ${item.skipped} 回、未記録 ${item.unrecorded} 回`
                return <div className={`week-day ${currentDay ? 'week-day-today' : ''} ${isFuture ? 'week-day-future' : ''}`} role="listitem" key={item.day}><span>{dateLabel(item.day, { weekday: 'short' })}</span><strong>{dateLabel(item.day, { day: 'numeric' })}</strong><i className={dotClass} aria-label={isFuture ? '予定日' : dayStatus} />{!isFuture && <small aria-label={dayStatus}>{item.taken}服・{item.skipped}休・{item.unrecorded}未</small>}</div>
              })}
            </div><p className="week-summary-detail">予定 {weekStats.planned} ・服薬済み {weekStats.taken} ・休薬 {weekStats.skipped} ・未記録 {weekStats.unrecorded} ・対象 {weekStats.eligible}</p></CardContent>
          </Card>
        </section>

        <aside className="dashboard-secondary">
          <Card className="content-card adherence-card">
            <CardHeader className="section-card-header"><div><span className="eyebrow">MONTHLY PROGRESS</span><CardTitle>今月の服薬実施率</CardTitle></div></CardHeader>
            <CardContent>
              <div className="adherence-score"><div className={`adherence-ring ${monthStats.adherence === null ? 'adherence-ring-empty' : ''}`} style={{ '--progress': `${(monthStats.adherence ?? 0) * 3.6}deg` } as React.CSSProperties}><span><strong>{formatAdherenceRate(monthStats.adherence)}</strong><small>服薬実施率</small></span></div><div className="adherence-copy"><strong>{monthStats.taken} 回</strong><span>服薬済み</span><p>{monthStats.adherence === null ? '今月の対象となる予定はありません。' : monthStats.adherence >= 80 ? 'この調子で続けていきましょう。' : 'ひとつずつ、できた記録を積み重ねましょう。'}</p></div></div>
              <div className="adherence-footnote"><span>予定 {monthStats.planned} 回</span><span><i className="legend-dot legend-dot-green" />休薬 {monthStats.skipped} 回</span><span><i className="legend-dot legend-dot-gray" />未記録 {monthStats.unrecorded} 回</span><span>対象 {monthStats.eligible} 回</span></div>
              <p className="history-disclaimer">服薬予定の変更やお薬の削除により、過去の集計結果が変わる場合があります。</p>
            </CardContent>
          </Card>

          <Card className="content-card stock-card">
            <CardHeader className="section-card-header"><div><span className="eyebrow">STOCK CHECK</span><CardTitle>お薬の残量</CardTitle></div><Link className="icon-link" href="/medicines" aria-label="お薬一覧を見る"><ArrowRight aria-hidden="true" /></Link></CardHeader>
            <CardContent className="stock-list">
              {medicines.length === 0 ? <p className="muted-empty">お薬を登録すると、残量が表示されます。</p> : medicines.slice(0, 3).map((medicine: Medicine) => <div className="stock-item" key={medicine.medicine_id}><div className="stock-item-heading"><span className="stock-pill-icon"><Pill aria-hidden="true" /></span><div><strong>{medicine.medicine_name}</strong><span>{medicine.current_stock <= medicine.low_stock_threshold ? '補充の目安です' : '残量は十分です'}</span></div>{medicine.current_stock <= medicine.low_stock_threshold && <span className="low-stock-dot" aria-label="残量が少ない" />}</div><StockMeter current={medicine.current_stock} initial={medicine.initial_stock} threshold={medicine.low_stock_threshold} /></div>)}
              {medicines.length > 3 && <Link className="subtle-link stock-more" href="/medicines">すべてのお薬を見る <ChevronRight aria-hidden="true" /></Link>}
            </CardContent>
          </Card>

          <div className="gentle-reminder"><span><Sparkles aria-hidden="true" /></span><p><strong>小さな積み重ねが、毎日の安心に。</strong><br />記録はいつでもあとから確認できます。</p></div>
        </aside>
      </div>

      <div className="dashboard-bottom-link"><Link href="/history">これまでの服薬履歴を見る <ArrowRight aria-hidden="true" /></Link></div>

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
