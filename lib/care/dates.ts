const tokyoDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Tokyo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

export function dateKey(date: Date) {
  const parts = Object.fromEntries(
    tokyoDateFormatter.formatToParts(date).map(({ type, value }) => [type, value]),
  )
  return `${parts.year}-${parts.month}-${parts.day}`
}

export function parseDateKey(value: string) {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day, 12))
}

export function addDays(value: string, amount: number) {
  const date = parseDateKey(value)
  date.setUTCDate(date.getUTCDate() + amount)
  return dateKey(date)
}

export function monthStart(value: string) {
  const date = parseDateKey(value)
  return dateKey(new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1, 12)))
}

export function monthEnd(value: string) {
  const date = parseDateKey(value)
  return dateKey(new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0, 12)))
}

export function monthKey(value: string) {
  return value.slice(0, 7)
}

export function monthLabel(value: string) {
  return new Intl.DateTimeFormat('ja-JP', {
    timeZone: 'UTC',
    year: 'numeric',
    month: 'long',
  }).format(parseDateKey(`${value}-01`))
}

export function dateLabel(value: string, options: Intl.DateTimeFormatOptions = { month: 'long', day: 'numeric', weekday: 'short' }) {
  return new Intl.DateTimeFormat('ja-JP', { ...options, timeZone: 'UTC' }).format(parseDateKey(value))
}

export function timeLabel(value: string) {
  return value.slice(0, 5)
}

export function currentWeekKeys(value: string) {
  const date = parseDateKey(value)
  const mondayOffset = (date.getUTCDay() + 6) % 7
  const monday = addDays(value, -mondayOffset)
  return Array.from({ length: 7 }, (_, index) => addDays(monday, index))
}

export function daysBetweenInclusive(start: string, end: string) {
  if (start > end) return 0
  return (parseDateKey(end).getTime() - parseDateKey(start).getTime()) / 86_400_000 + 1
}

export function isScheduleDueTokyo(date: string, time: string, now: Date) {
  const normalizedTime = time.length === 5 ? `${time}:00` : time
  const scheduledAt = new Date(`${date}T${normalizedTime}+09:00`)
  return Number.isFinite(scheduledAt.getTime()) && scheduledAt.getTime() <= now.getTime()
}
