export type DoseSchedule = {
  key: string
  label: string
  time: string
  quantity: number
}

export type Medicine = {
  medicine_id: string
  customer_id: string
  medicine_name: string
  description: string
  initial_stock: number
  current_stock: number
  low_stock_threshold: number
  dosage_schedule: DoseSchedule[]
  created_at: string
  updated_at: string
}

export type MedicationLogStatus = 'taken' | 'skipped'

export type MedicationLog = {
  medication_log_id: string
  customer_id: string
  medicine_id: string
  schedule_key: string
  scheduled_date: string
  scheduled_time: string
  medicine_name_snapshot: string
  schedule_label_snapshot: string
  quantity: number
  status: MedicationLogStatus
  taken_at: string | null
  note: string
  created_at: string
}

export type DoseEntry = {
  medicine: Medicine
  schedule: DoseSchedule
  date: string
  log?: MedicationLog
}

export type HistoryDoseEntry = {
  key: string
  medicineId: string
  medicineName: string
  schedule: DoseSchedule
  date: string
  log?: MedicationLog
}
