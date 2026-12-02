export type AttendanceDay = { scheduleDate: string; workLength: number | null }
export type Period = 'week' | 'month'

const shanghaiDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
})
const hoursFormat = new Intl.NumberFormat('en-US', {
  useGrouping: false, minimumFractionDigits: 2, maximumFractionDigits: 2,
})

export function todayInShanghai(now = new Date()): string {
  const parts = shanghaiDate.formatToParts(now)
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find(part => part.type === type)?.value
  return `${value('year')}-${value('month')}-${value('day')}`
}

function dateAt(date: string) {
  return new Date(`${date}T00:00:00Z`)
}

function dateKey(date: Date) {
  return date.toISOString().slice(0, 10)
}

function validDate(date: unknown): date is string {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false
  const parsed = dateAt(date)
  return Number.isFinite(parsed.getTime()) && dateKey(parsed) === date
}

export function normalizeDays(data: unknown): AttendanceDay[] | null {
  if (!Array.isArray(data)) return null
  const days = new Map<string, AttendanceDay>()
  for (const row of data) {
    if (!row || typeof row !== 'object') continue
    const { scheduleDate, workLength } = row as Record<string, unknown>
    if (!validDate(scheduleDate)) continue
    if (workLength !== null && (typeof workLength !== 'number' || !Number.isFinite(workLength) || workLength < 0)) continue
    days.set(scheduleDate, { scheduleDate, workLength })
  }
  return [...days.values()]
}

export function readAttendance(payload: unknown): AttendanceDay[] | null {
  if (!payload || typeof payload !== 'object') return null
  const { code, status, data } = payload as Record<string, unknown>
  return code === 200 && status === 0 ? normalizeDays(data) : null
}

function startOf(period: Period, anchor: string) {
  if (period === 'month') return `${anchor.slice(0, 7)}-01`
  const date = dateAt(anchor)
  date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7)
  return dateKey(date)
}

function endOf(period: Period, start: string) {
  const date = dateAt(start)
  if (period === 'month') date.setUTCMonth(date.getUTCMonth() + 1, 0)
  else date.setUTCDate(date.getUTCDate() + 6)
  return dateKey(date)
}

export function availablePeriods(days: readonly AttendanceDay[], period: Period, today: string) {
  const starts = new Set([startOf(period, today)])
  for (const { scheduleDate } of days) {
    if (scheduleDate <= today) starts.add(startOf(period, scheduleDate))
  }
  return [...starts].sort().reverse()
}

export function summarize(days: readonly AttendanceDay[], period: Period, anchor: string, today: string) {
  const start = startOf(period, anchor)
  const end = endOf(period, start)
  let covered = 0
  let total = 0
  let count = 0
  for (const { scheduleDate, workLength } of days) {
    if (scheduleDate < start || scheduleDate > end || scheduleDate > today) continue
    covered += 1
    if (workLength !== null && workLength > 0) {
      total += workLength
      count += 1
    }
  }
  const average = count ? hoursFormat.format(total / count) : null
  return { start, end, average, count, covered }
}
