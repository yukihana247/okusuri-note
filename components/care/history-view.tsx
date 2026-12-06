'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { CalendarDays, Check, ChevronLeft, ChevronRight, Circle, Clock3, Minus, Pill } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useTokyoClock } from '@/components/care/use-tokyo-clock'
import { ErrorState, EmptyState, LoadingState, PageIntro } from '@/components/care/shared-ui'
import { useMedicationLogs, useMedicines } from '@/components/care/use-care-data'
import { addDays, dateKey, dateLabel, daysBetweenInclusive, monthEnd, monthKey, monthLabel, monthStart, parseDateKey, timeLabel } from '@/lib/care/dates'
import { buildHistoryDoseEntries, formatAdherenceRate, summarizeDoseEntries } from '@/lib/care/schedule-stats'
import type { HistoryDoseEntry } from '@/lib/care/types'

function shiftMonth(value: string, amount: number) {
  const [year, month] = value.split('-').map(Number)
  return monthKey(dateKey(new Date(Date.UTC(year, month - 1 + amount, 1, 12))))
}

export function HistoryView() {
  const { now, today } = useTokyoClock()
  const currentMonth = monthKey(today)
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null)
  const activeMonth = selectedMonth ?? currentMonth
  const [filter, setFilter] = useState<'all' | 'taken' | 'skipped' | 'unrecorded'>('all')
  const from = monthStart(`${activeMonth}-01`)
  const to = monthEnd(from)
  const { medicines, error: medicineError, isLoading: medicinesLoading, mutate: refreshMedicines } = useMedicines()
  const { logs, error: logsError, isLoading: logsLoading, mutate: refreshLogs } = useMedicationLogs(from, to)

  const rangeEnd = activeMonth > currentMonth ? '' : activeMonth === currentMonth ? today : to
  const entries = useMemo(() => buildHistoryDoseEntries(medicines, from, rangeEnd, logs), [medicines, from, rangeEnd, logs])
  const summary = summarizeDoseEntries(entries, now)
  const visibleEntries = entries.filter((entry) => {
    if (filter === 'all') return true
    if (filter === 'taken') return entry.log?.status === 'taken'
    if (filter === 'skipped') return entry.log?.status === 'skipped'
    return !entry.log
  })
  const groups = useMemo(() => {
    const entriesByDate = new Map<string, HistoryDoseEntry[]>()
    visibleEntries.forEach((entry) => entriesByDate.set(entry.date, [...(entriesByDate.get(entry.date) ?? []), entry]))
    return Array.from(entriesByDate.entries())
  }, [visibleEntries])
  const dailyCounts = useMemo(() => {
    const rowsByDay = new Map<string, HistoryDoseEntry[]>()
    entries.forEach((entry) => rowsByDay.set(entry.date, [...(rowsByDay.get(entry.date) ?? []), entry]))
    return new Map(Array.from(rowsByDay, ([day, rows]) => [day, summarizeDoseEntries(rows, now)]))
  }, [entries, now])
  const days = rangeEnd
    ? Array.from({ length: daysBetweenInclusive(from, rangeEnd) }, (_, index) => addDays(from, index))
    : []
  const firstWeekday = parseDateKey(from).getUTCDay()

  if (medicinesLoading || logsLoading) return <LoadingState label="服薬履歴を読み込んでいます" />
  if (medicineError || logsError) return <ErrorState onRetry={() => { void refreshMedicines(); void refreshLogs() }} />

  return (
    <div className="care-page history-page">
      <PageIntro eyebrow="YOUR MEDICATION HISTORY" description="日々の記録と服薬状況を振り返ることができます。" />

      <Card className="history-month-card"><CardContent className="history-month-content">
        <div className="history-month-copy"><span className="history-calendar-icon"><CalendarDays aria-hidden="true" /></span><div><span className="eyebrow">MONTHLY REVIEW</span><strong>{monthLabel(`${activeMonth}-01`)}</strong></div></div>
        <div className="month-controls"><Button variant="outline" size="icon" aria-label="前の月" onClick={() => setSelectedMonth(shiftMonth(activeMonth, -1))}><ChevronLeft aria-hidden="true" /></Button><label className="sr-only" htmlFor="history-month">履歴の月</label><Input id="history-month" type="month" value={activeMonth} max={currentMonth} onChange={(event) => event.target.value && event.target.value <= currentMonth && setSelectedMonth(event.target.value)} /><Button variant="outline" size="icon" aria-label="次の月" disabled={activeMonth >= currentMonth} onClick={() => setSelectedMonth(shiftMonth(activeMonth, 1))}><ChevronRight aria-hidden="true" /></Button></div>
      </CardContent></Card>

      <section className="history-stat-grid" aria-label="月ごとの服薬状況">
        <Card className="history-stat-card"><CardContent><span className="history-stat-icon history-stat-icon-green"><Check aria-hidden="true" /></span><div><span>服薬済み</span><strong>{summary.taken}<small> 回</small></strong></div></CardContent></Card>
        <Card className="history-stat-card"><CardContent><span className="history-stat-icon history-stat-icon-peach"><Minus aria-hidden="true" /></span><div><span>休薬</span><strong>{summary.skipped}<small> 回</small></strong></div></CardContent></Card>
        <Card className="history-stat-card history-rate-card"><CardContent><span className="history-stat-icon history-stat-icon-blue"><Pill aria-hidden="true" /></span><div><span>服薬実施率</span><strong>{summary.adherence === null ? '対象なし' : <>{summary.adherence}<small>%</small></>}</strong><small className="history-rate-meta">予定 {summary.planned} 回 ・対象 {summary.eligible} 回 ・未記録 {summary.unrecorded} 回</small></div><div className="history-rate-bar" role={summary.eligible > 0 ? 'progressbar' : undefined} aria-label={summary.eligible > 0 ? '月間服薬実施率' : undefined} aria-valuenow={summary.adherence ?? undefined} aria-valuemin={0} aria-valuemax={100} aria-hidden={summary.eligible === 0 || undefined}><span style={{ width: `${summary.adherence ?? 0}%` }} /></div></CardContent></Card>
      </section>

      <div className="history-columns">
        <Card className="content-card calendar-card">
          <CardHeader className="section-card-header"><div><span className="eyebrow">MONTHLY CALENDAR</span><CardTitle>日ごとの記録</CardTitle></div></CardHeader>
          <CardContent>
            <div className="calendar-grid" role="grid" aria-label={`${monthLabel(`${activeMonth}-01`)}の服薬記録`}>
              {['日', '月', '火', '水', '木', '金', '土'].map((day) => <span className="calendar-weekday" role="columnheader" key={day}>{day}</span>)}
              {Array.from({ length: firstWeekday }, (_, index) => <span className="calendar-blank" aria-hidden="true" key={`blank-${index}`} />)}
              {days.map((day) => {
                const daySummary = dailyCounts.get(day)
                const complete = !!daySummary && daySummary.eligible > 0 && daySummary.taken === daySummary.eligible
                const partial = !!daySummary && daySummary.taken > 0 && !complete
                const skippedOnly = !!daySummary && daySummary.taken === 0 && daySummary.skipped > 0 && daySummary.unrecorded === 0
                const markerClass = complete ? 'calendar-mark calendar-mark-complete' : partial ? 'calendar-mark calendar-mark-partial' : skippedOnly ? 'calendar-mark calendar-mark-skipped' : 'calendar-mark'
                const label = daySummary
                  ? `服薬済み ${daySummary.taken} 回、休薬 ${daySummary.skipped} 回、未記録 ${daySummary.unrecorded} 回`
                  : '予定なし'
                return <div className={`calendar-cell ${day === today ? 'calendar-cell-today' : ''}`} role="gridcell" key={day} aria-label={`${dateLabel(day, { month: 'long', day: 'numeric' })}: ${label}`}><span>{Number(day.slice(8, 10))}</span>{daySummary && <i className={markerClass} aria-hidden="true" />}</div>
              })}
            </div>
            <div className="calendar-legend"><span><i className="legend-dot legend-dot-green" />すべて服薬済み</span><span><i className="legend-dot legend-dot-peach" />一部服薬済み</span><span><i className="legend-dot legend-dot-skip" />休薬のみ</span><span><i className="legend-dot legend-dot-gray" />未記録あり</span></div>
          </CardContent>
        </Card>

        <Card className="content-card history-list-card">
          <CardHeader className="section-card-header"><div><span className="eyebrow">DOSE LOG</span><CardTitle>服薬の記録</CardTitle></div><span className="history-count">{visibleEntries.length} 件</span></CardHeader>
          <CardContent>
            <div className="history-filter" role="group" aria-label="履歴の絞り込み">
              {([
                { key: 'all', label: 'すべて' },
                { key: 'taken', label: '服薬済み' },
                { key: 'skipped', label: '休薬' },
                { key: 'unrecorded', label: '未記録' },
              ] as const).map(({ key, label }) => <button key={key} type="button" className={filter === key ? 'filter-chip filter-chip-active' : 'filter-chip'} aria-pressed={filter === key} onClick={() => setFilter(key)}>{label}</button>)}
            </div>
            {!medicines.length && entries.length === 0 ? <EmptyState title="まだ記録がありません" description="お薬を登録すると、毎日の服薬状況をここで振り返れます。" action={{ href: '/medicines', label: 'お薬を登録' }} /> : groups.length === 0 ? <div className="history-filter-empty">この条件に当てはまる記録はありません。</div> : (
              <div className="history-day-groups">
                {groups.map(([day, dayEntries]) => {
                  const daySummary = summarizeDoseEntries(dayEntries, now)
                  return <section className="history-day-group" key={day}>
                    <div className="history-day-heading"><strong>{dateLabel(day, { month: 'long', day: 'numeric', weekday: 'short' })}</strong><span>服薬 {daySummary.taken} ・休薬 {daySummary.skipped} ・未記録 {daySummary.unrecorded}</span></div>
                    <ul className="history-entry-list">
                      {dayEntries.map((entry) => {
                        const status = entry.log?.status ?? 'unrecorded'
                        const statusLabel = status === 'taken' ? '服薬済み' : status === 'skipped' ? '休薬' : '未記録'
                        const markClass = status === 'taken' ? 'history-entry-mark history-entry-mark-taken' : status === 'skipped' ? 'history-entry-mark history-entry-mark-skipped' : 'history-entry-mark'
                        return <li className="history-entry" key={entry.key}>
                          <span className={markClass}>{status === 'taken' ? <Check aria-hidden="true" /> : status === 'skipped' ? <Minus aria-hidden="true" /> : <Circle aria-hidden="true" />}</span>
                          <div className="history-entry-main"><strong>{entry.log?.medicine_name_snapshot ?? entry.medicineName}</strong><span>{entry.log?.schedule_label_snapshot ?? entry.schedule.label} ・ {entry.log?.quantity ?? entry.schedule.quantity}錠</span>{entry.log?.note && <small>「{entry.log.note}」</small>}</div>
                          <span className="history-entry-time"><Clock3 aria-hidden="true" />{timeLabel(entry.log?.scheduled_time ?? entry.schedule.time)}</span>
                          <Badge className={status === 'taken' ? 'taken-badge' : status === 'skipped' ? 'skipped-badge' : 'missed-badge'}>{statusLabel}</Badge>
                        </li>
                      })}
                    </ul>
                  </section>
                })}
              </div>
            )}
            <p className="history-disclaimer">未記録の表示は、現在登録されている服薬予定をもとにしています。</p>
          </CardContent>
        </Card>
      </div>

      <div className="history-bottom-link"><Link href="/records">今日の服薬を記録する <ChevronRight aria-hidden="true" /></Link></div>
    </div>
  )
}
