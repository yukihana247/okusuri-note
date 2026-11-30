'use client'

import { useState, type FormEvent } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldError, FieldGroup, FieldLabel, FieldSet, FieldLegend } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { createClient } from '@/lib/supabase/client'
import type { DoseSchedule, Medicine } from '@/lib/care/types'
import { getCareErrorMessage } from '@/components/care/use-care-data'
import { StatusMessage } from '@/components/care/shared-ui'

type ScheduleDraft = Omit<DoseSchedule, 'quantity'> & { quantity: string }

function normalizeIntegerInput(value: string) {
  if (!/^\d+$/.test(value)) return value
  return value.replace(/^0+(?=\d)/, '')
}

function getIntegerInputError(value: string, label: string, min: number, max: number) {
  if (value === '') return `${label}を入力してください。`
  if (!/^\d+$/.test(value)) return `${label}は${min}以上の整数で入力してください。`
  const numericValue = Number(value)
  if (!Number.isSafeInteger(numericValue) || numericValue < min || numericValue > max) {
    return `${label}は${min}〜${max}の整数で入力してください。`
  }
  return ''
}

export function MedicineFormDialog({
  medicine,
  onClose,
  onSaved,
}: {
  medicine: Medicine | null
  onClose: () => void
  onSaved: () => void
}) {
  const [name, setName] = useState(medicine?.medicine_name ?? '')
  const [description, setDescription] = useState(medicine?.description ?? '')
  const [initialStock, setInitialStock] = useState(String(medicine?.initial_stock ?? 0))
  const [currentStock, setCurrentStock] = useState(String(medicine?.current_stock ?? 0))
  const [threshold, setThreshold] = useState(String(medicine?.low_stock_threshold ?? 7))
  const [schedule, setSchedule] = useState<ScheduleDraft[]>(() =>
    (medicine?.dosage_schedule ?? [
      { key: 'morning', label: '朝', time: '08:00', quantity: 1 },
    ]).map((item) => ({ ...item, quantity: String(item.quantity) })),
  )
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  function updateIntegerDraft(key: string, value: string, setValue: (value: string) => void) {
    setValue(normalizeIntegerInput(value))
    setFieldErrors((current) => {
      if (!current[key]) return current
      const next = { ...current }
      delete next[key]
      return next
    })
    setError('')
  }

  function updateSchedule(index: number, values: Partial<ScheduleDraft>) {
    setSchedule((items) => items.map((item, itemIndex) => itemIndex === index ? { ...item, ...values } : item))
  }

  function addSchedule() {
    if (schedule.length >= 8) return
    const key = `dose-${globalThis.crypto.randomUUID()}`
    setSchedule((items) => [...items, { key, label: '昼', time: '12:00', quantity: '1' }])
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')

    const nextFieldErrors: Record<string, string> = {}
    const initialStockError = getIntegerInputError(initialStock, '開始時の錠数', 0, 100000)
    const currentStockError = getIntegerInputError(currentStock, '現在の残量', 0, 100000)
    const thresholdError = getIntegerInputError(threshold, '補充の目安', 0, 100000)

    if (initialStockError) nextFieldErrors.initialStock = initialStockError
    if (currentStockError) nextFieldErrors.currentStock = currentStockError
    if (thresholdError) nextFieldErrors.threshold = thresholdError
    schedule.forEach((item) => {
      const quantityError = getIntegerInputError(item.quantity, `${item.label}の錠数`, 1, 20)
      if (quantityError) nextFieldErrors[`schedule-${item.key}`] = quantityError
    })

    setFieldErrors(nextFieldErrors)
    if (Object.keys(nextFieldErrors).length > 0) return

    setPending(true)
    const supabase = createClient()
    const { error: saveError } = await supabase.rpc('save_medicine', {
      p_medicine_id: medicine?.medicine_id ?? null,
      p_name: name.trim(),
      p_description: description.trim(),
      p_initial_stock: Number(initialStock),
      p_current_stock: Number(currentStock),
      p_low_stock_threshold: Number(threshold),
      p_schedule: schedule.map((item) => ({ ...item, quantity: Number(item.quantity) })),
    })
    setPending(false)

    if (saveError) {
      setError(getCareErrorMessage(saveError))
      return
    }
    await onSaved()
    onClose()
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="medicine-dialog-content">
        <DialogHeader>
          <span className="eyebrow">MEDICATION DETAILS</span>
          <DialogTitle>{medicine ? 'お薬の情報を編集' : 'お薬を追加'}</DialogTitle>
          <DialogDescription>名前や残量、毎日の服薬予定を登録します。</DialogDescription>
        </DialogHeader>
        <form className="medicine-form" onSubmit={handleSubmit}>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="medicine-name">お薬の名前</FieldLabel>
              <Input id="medicine-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="例：朝のお薬" required maxLength={120} />
            </Field>
            <Field>
              <FieldLabel htmlFor="medicine-description">メモ（任意）</FieldLabel>
              <Textarea id="medicine-description" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="服用時の注意など" maxLength={500} rows={2} />
            </Field>
            <FieldSet className="form-fieldset">
              <FieldLegend variant="label">お薬の残量</FieldLegend>
              <div className="medicine-number-grid">
                <Field data-invalid={Boolean(fieldErrors.initialStock)}>
                  <FieldLabel htmlFor="initial-stock">開始時の錠数</FieldLabel>
                  <Input id="initial-stock" type="text" inputMode="numeric" value={initialStock} onChange={(event) => updateIntegerDraft('initialStock', event.target.value, setInitialStock)} aria-required="true" aria-invalid={Boolean(fieldErrors.initialStock)} aria-describedby={fieldErrors.initialStock ? 'initial-stock-error' : undefined} />
                  {fieldErrors.initialStock && <FieldError id="initial-stock-error">{fieldErrors.initialStock}</FieldError>}
                </Field>
                <Field data-invalid={Boolean(fieldErrors.currentStock)}>
                  <FieldLabel htmlFor="current-stock">現在の残量</FieldLabel>
                  <Input id="current-stock" type="text" inputMode="numeric" value={currentStock} onChange={(event) => updateIntegerDraft('currentStock', event.target.value, setCurrentStock)} aria-required="true" aria-invalid={Boolean(fieldErrors.currentStock)} aria-describedby={fieldErrors.currentStock ? 'current-stock-error' : undefined} />
                  {fieldErrors.currentStock && <FieldError id="current-stock-error">{fieldErrors.currentStock}</FieldError>}
                </Field>
                <Field data-invalid={Boolean(fieldErrors.threshold)}>
                  <FieldLabel htmlFor="low-threshold">補充の目安</FieldLabel>
                  <Input id="low-threshold" type="text" inputMode="numeric" value={threshold} onChange={(event) => updateIntegerDraft('threshold', event.target.value, setThreshold)} aria-required="true" aria-invalid={Boolean(fieldErrors.threshold)} aria-describedby={fieldErrors.threshold ? 'low-threshold-error' : undefined} />
                  {fieldErrors.threshold && <FieldError id="low-threshold-error">{fieldErrors.threshold}</FieldError>}
                </Field>
              </div>
            </FieldSet>
            <FieldSet className="form-fieldset">
              <div className="schedule-field-heading">
                <div><FieldLegend variant="label">毎日の服薬予定</FieldLegend><p>時間と1回に飲む錠数を設定してください。</p></div>
                <Button type="button" variant="outline" size="sm" onClick={addSchedule} disabled={schedule.length >= 8}><Plus aria-hidden="true" />追加</Button>
              </div>
              <div className="schedule-editor-list">
                {schedule.map((item, index) => (
                  <div className="schedule-editor-row" key={item.key}>
                    <Field>
                      <FieldLabel htmlFor={`schedule-label-${index}`}>タイミング</FieldLabel>
                      <select id={`schedule-label-${index}`} className="care-select" value={item.label} onChange={(event) => updateSchedule(index, { label: event.target.value })}>
                        <option value="朝">朝</option><option value="昼">昼</option><option value="夕">夕</option><option value="就寝前">就寝前</option><option value="その他">その他</option>
                      </select>
                    </Field>
                    <Field>
                      <FieldLabel htmlFor={`schedule-time-${index}`}>時刻</FieldLabel>
                      <Input id={`schedule-time-${index}`} type="time" value={item.time} onChange={(event) => updateSchedule(index, { time: event.target.value })} required />
                    </Field>
                    <Field data-invalid={Boolean(fieldErrors[`schedule-${item.key}`])}>
                      <FieldLabel htmlFor={`schedule-quantity-${index}`}>錠数</FieldLabel>
                      <Input id={`schedule-quantity-${index}`} type="text" inputMode="numeric" value={item.quantity} onChange={(event) => updateIntegerDraft(`schedule-${item.key}`, event.target.value, (value) => updateSchedule(index, { quantity: value }))} aria-required="true" aria-invalid={Boolean(fieldErrors[`schedule-${item.key}`])} aria-describedby={fieldErrors[`schedule-${item.key}`] ? `schedule-quantity-${item.key}-error` : undefined} />
                      {fieldErrors[`schedule-${item.key}`] && <FieldError id={`schedule-quantity-${item.key}-error`}>{fieldErrors[`schedule-${item.key}`]}</FieldError>}
                    </Field>
                    <Button type="button" variant="ghost" size="icon-sm" className="remove-schedule" aria-label={`${item.label}の予定を削除`} onClick={() => setSchedule((items) => items.filter((_, itemIndex) => itemIndex !== index))} disabled={schedule.length <= 1}><Trash2 aria-hidden="true" /></Button>
                  </div>
                ))}
              </div>
            </FieldSet>
          </FieldGroup>
          {error && <StatusMessage tone="error">{error}</StatusMessage>}
          <DialogFooter className="medicine-form-footer">
            <Button type="button" variant="outline" onClick={onClose} disabled={pending}>キャンセル</Button>
            <Button type="submit" disabled={pending}>{pending ? '保存中…' : medicine ? '変更を保存' : 'お薬を登録'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
