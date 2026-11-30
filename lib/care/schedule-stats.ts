import { addDays, dateKey, isScheduleDueTokyo } from '@/lib/care/dates'
import type { DoseEntry, DoseSchedule, HistoryDoseEntry, Medicine, MedicationLog } from '@/lib/care/types'

export function doseKey(medicineId: string, scheduleKey: string, date: string) {
  return `${medicineId}:${scheduleKey}:${date}`
}

export function doseEntryKey(entry: DoseEntry) {
  return doseKey(entry.medicine.medicine_id, entry.schedule.key, entry.date)
}

export function createDoseLogMap(logs: MedicationLog[]) {
  return new Map(logs.map((log) => [
    doseKey(log.medicine_id, log.schedule_key, log.scheduled_date),
    log,
  ]))
}

export function buildDoseEntries(
  medicines: Medicine[],
  from: string,
  through: string,
  logsByKey: ReadonlyMap<string, MedicationLog>,
) {
  const entries: DoseEntry[] = []
  if (!through || through < from) return entries

  const registeredOn = new Map(medicines.map((medicine) => [
    medicine.medicine_id,
    dateKey(new Date(medicine.created_at)),
  ]))

  for (let day = from; day <= through; day = addDays(day, 1)) {
    for (const medicine of medicines) {
      if (registeredOn.get(medicine.medicine_id)! > day) continue
      for (const schedule of medicine.dosage_schedule) {
        entries.push({
          medicine,
          schedule,
          date: day,
          log: logsByKey.get(doseKey(medicine.medicine_id, schedule.key, day)),
        })
      }
    }
  }

  return entries
}

export function buildHistoryDoseEntries(
  medicines: Medicine[],
  from: string,
  through: string,
  logs: MedicationLog[],
): HistoryDoseEntry[] {
  if (!through || through < from) return []

  const logsByKey = createDoseLogMap(logs.filter((log) =>
    log.scheduled_date >= from && log.scheduled_date <= through,
  ))
  const entriesByKey = new Map<string, HistoryDoseEntry>()
  const medicineById = new Map(medicines.map((medicine) => [medicine.medicine_id, medicine]))

  for (const entry of buildDoseEntries(medicines, from, through, logsByKey)) {
    const key = doseEntryKey(entry)
    entriesByKey.set(key, {
      key,
      medicineId: entry.medicine.medicine_id,
      medicineName: entry.medicine.medicine_name,
      schedule: entry.schedule,
      date: entry.date,
      log: logsByKey.get(key),
    })
  }

  for (const log of logsByKey.values()) {
    const key = doseKey(log.medicine_id, log.schedule_key, log.scheduled_date)
    if (entriesByKey.has(key)) continue

    const medicine = medicineById.get(log.medicine_id)
    const schedule = medicine?.dosage_schedule.find((item) => item.key === log.schedule_key)
    entriesByKey.set(key, {
      key,
      medicineId: log.medicine_id,
      medicineName: log.medicine_name_snapshot || medicine?.medicine_name || '登録解除済みのお薬',
      schedule: {
        key: log.schedule_key,
        label: log.schedule_label_snapshot || schedule?.label || 'その他',
        time: log.scheduled_time || schedule?.time || '00:00',
        quantity: log.quantity ?? schedule?.quantity ?? 0,
      },
      date: log.scheduled_date,
      log,
    })
  }

  return Array.from(entriesByKey.values()).sort((a, b) =>
    b.date.localeCompare(a.date)
    || b.medicineName.localeCompare(a.medicineName, 'ja')
    || b.schedule.time.localeCompare(a.schedule.time)
    || b.schedule.key.localeCompare(a.schedule.key),
  )
}

export function summarizeDoseEntries<T extends { date: string; schedule: Pick<DoseSchedule, 'time'>; log?: MedicationLog }>(entries: T[], now: Date) {
  const planned = entries.length
  const taken = entries.filter((entry) => entry.log?.status === 'taken').length
  const skipped = entries.filter((entry) => entry.log?.status === 'skipped').length
  const unrecorded = Math.max(0, planned - taken - skipped)
  const overdueUnrecorded = entries.filter((entry) =>
    !entry.log && isScheduleDueTokyo(entry.date, entry.schedule.time, now),
  ).length
  const eligible = taken + overdueUnrecorded
  const adherence = eligible === 0
    ? null
    : Math.min(100, Math.round((taken / eligible) * 100))

  return { planned, taken, skipped, unrecorded, overdueUnrecorded, eligible, adherence }
}

export function formatAdherenceRate(adherence: number | null) {
  return adherence === null ? '対象なし' : `${adherence}%`
}
