'use client'

import useSWR, { useSWRConfig } from 'swr'
import { createClient } from '@/lib/supabase/client'
import type { Medicine, MedicationLog } from '@/lib/care/types'
import { useCareSession } from '@/components/care/data-provider'

const MEDICINE_COLUMNS = 'medicine_id, customer_id, medicine_name, description, initial_stock, current_stock, low_stock_threshold, dosage_schedule, created_at, updated_at'
const LOG_COLUMNS = 'medication_log_id, customer_id, medicine_id, schedule_key, scheduled_date, scheduled_time, medicine_name_snapshot, schedule_label_snapshot, quantity, taken_at, note, created_at'
const LOG_COLUMNS_WITH_STATUS = `${LOG_COLUMNS}, status`

type MedicationLogKey = ['medication-logs', string, string, string]
type RefreshCareDataOptions = {
  logRange: { from: string; to: string }
  allLogRanges?: boolean
  refreshMedicines?: boolean
}

type CareDataRefreshTask =
  | { kind: 'logs'; range: { from: string; to: string }; run: () => Promise<void> }
  | { kind: 'medicines'; run: () => Promise<void> }

export type CareDataOperationStatus = 'unknown' | 'confirmed' | 'not-confirmed'

export class CareDataRefreshError extends Error {
  constructor(
    readonly failedLogRanges: Array<{ from: string; to: string }>,
    readonly medicinesFailed: boolean,
  ) {
    super('Failed to synchronize medication data')
    this.name = 'CareDataRefreshError'
  }
}

export function isValidUuidString(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
}

export function getCareDataSyncErrorMessage(error: unknown, operationStatus: CareDataOperationStatus = 'unknown') {
  const refreshError = error instanceof CareDataRefreshError ? error : null
  const failedScopes = refreshError
    ? [
        ...refreshError.failedLogRanges.map(({ from, to }) => `服薬ログ ${from === to ? from : `${from}〜${to}`}`),
        ...(refreshError.medicinesFailed ? ['薬情報'] : []),
      ]
    : ['服薬ログ・薬情報']
  const statusMessage = operationStatus === 'confirmed'
    ? '処理自体はRPCで確認されましたが、'
    : operationStatus === 'not-confirmed'
      ? 'RPCから成功を確認できる戻り値が得られませんでした。'
      : '処理結果を確認できません。'
  const failureMessage = failedScopes.length > 0
    ? `再取得できなかった範囲: ${failedScopes.join('、')}。`
    : '再取得できなかった範囲を特定できません。'

  return `${statusMessage}${failureMessage}表示中の内容は最新でない可能性があります。画面を更新して再確認してください。`
}

function isMissingStatusColumn(error: unknown) {
  if (!error || typeof error !== 'object') return false
  const candidate = error as { code?: string; message?: string; details?: string }
  const message = `${candidate.message ?? ''} ${candidate.details ?? ''}`.toLowerCase()
  return candidate.code === '42703' && message.includes('status')
}

async function fetchMedicines(): Promise<Medicine[]> {
  const { data: rows, error: queryError } = await createClient()
    .from('medicines')
    .select(MEDICINE_COLUMNS)
    .order('medicine_name', { ascending: true })
  if (queryError) throw queryError
  return (rows ?? []) as unknown as Medicine[]
}

async function fetchMedicationLogs(from: string, to: string): Promise<MedicationLog[]> {
  const supabase = createClient()
  const statusResult = await supabase
    .from('medication_logs')
    .select(LOG_COLUMNS_WITH_STATUS)
    .gte('scheduled_date', from)
    .lte('scheduled_date', to)
    .order('scheduled_date', { ascending: false })
    .order('scheduled_time', { ascending: false })

  let rows: unknown[] | null = statusResult.data
  let queryError: unknown = statusResult.error
  let usedLegacyFormat = false

  if (isMissingStatusColumn(queryError)) {
    const legacyResult = await supabase
      .from('medication_logs')
      .select(LOG_COLUMNS)
      .gte('scheduled_date', from)
      .lte('scheduled_date', to)
      .order('scheduled_date', { ascending: false })
      .order('scheduled_time', { ascending: false })
    rows = legacyResult.data
    queryError = legacyResult.error
    usedLegacyFormat = true
  }

  if (queryError) throw queryError

  return (rows ?? []).map((row) => {
    const log = row as Record<string, unknown>
    if (usedLegacyFormat) return { ...log, status: 'taken' }
    if (log.status !== 'taken' && log.status !== 'skipped') {
      throw new Error('Invalid medication log status')
    }
    return { ...log, status: log.status }
  }) as unknown as MedicationLog[]
}

export function useMedicines() {
  const { userId } = useCareSession()
  const { data, error, isLoading, mutate } = useSWR<Medicine[]>(
    ['medicines', userId],
    fetchMedicines,
  )

  return { medicines: data ?? [], error, isLoading, mutate }
}

export function useMedicationLogs(from: string, to: string) {
  const { userId } = useCareSession()
  const { data, error, isLoading, mutate } = useSWR<MedicationLog[]>(
    ['medication-logs', userId, from, to],
    () => fetchMedicationLogs(from, to),
  )

  return { logs: data ?? [], error, isLoading, mutate }
}

export function useRefreshCareData() {
  const { userId } = useCareSession()
  const { mutate } = useSWRConfig()

  return async function refreshCareData({ logRange, allLogRanges = false, refreshMedicines = false }: RefreshCareDataOptions) {
    if (!userId) throw new Error('No active care session')

    const logKeys = new Map<string, MedicationLogKey>()
    const addLogKey = (key: MedicationLogKey) => {
      logKeys.set(`${key[2]}\u0000${key[3]}`, key)
    }
    addLogKey(['medication-logs', userId, logRange.from, logRange.to])

    if (allLogRanges) {
      await mutate((key) => {
        if (
          Array.isArray(key) &&
          key[0] === 'medication-logs' &&
          key[1] === userId &&
          typeof key[2] === 'string' &&
          typeof key[3] === 'string'
        ) {
          addLogKey(['medication-logs', userId, key[2], key[3]])
        }
        return false
      })
    }

    const refreshTasks: CareDataRefreshTask[] = Array.from(logKeys.values()).map((key) => ({
      kind: 'logs',
      range: { from: key[2], to: key[3] },
      run: async () => {
        const refreshedLogs = await fetchMedicationLogs(key[2], key[3])
        await mutate(key, refreshedLogs, { revalidate: false })
      },
    }))

    if (refreshMedicines) {
      refreshTasks.push({
        kind: 'medicines',
        run: async () => {
          const refreshedMedicines = await fetchMedicines()
          await mutate(['medicines', userId], refreshedMedicines, { revalidate: false })
        },
      })
    }

    const results = await Promise.allSettled(refreshTasks.map((task) => task.run()))
    const failedLogRanges: Array<{ from: string; to: string }> = []
    let medicinesFailed = false

    results.forEach((result, index) => {
      if (result.status === 'fulfilled') return
      const task = refreshTasks[index]
      if (task.kind === 'logs') failedLogRanges.push(task.range)
      else medicinesFailed = true
    })

    if (failedLogRanges.length > 0 || medicinesFailed) {
      throw new CareDataRefreshError(failedLogRanges, medicinesFailed)
    }
  }
}

export function isUniqueCareError(error: unknown) {
  return Boolean(error && typeof error === 'object' && 'code' in error && error.code === '23505')
}

export function getCareErrorMessage(error: unknown) {
  const details = error && typeof error === 'object'
    ? error as { message?: unknown; details?: unknown; hint?: unknown }
    : null
  const message = [
    error instanceof Error ? error.message : details?.message,
    details?.details,
    details?.hint,
  ].filter((part): part is string => typeof part === 'string').join(' ').toLowerCase()

  if (message.includes('not enough stock')) return '在庫が足りないため記録できません。お薬の残量を更新してください。'
  if (isUniqueCareError(error) || message.includes('duplicate') || message.includes('unique constraint') || message.includes('already exists')) return 'この服薬はすでに記録されています。'
  if (message.includes('medicine not found')) return 'お薬が見つかりません。画面を更新してください。'
  if (message.includes('dose details do not match')) return '予定が変更されています。画面を更新してから、もう一度お試しください。'
  return '保存できませんでした。入力内容を確認して、もう一度お試しください。'
}
