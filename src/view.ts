import type { Snapshot, Weekday } from './api'

export type Phase = 'idle' | 'active' | 'rest'
export type Panel = 'closed' | 'log' | 'details'
export const weekdays = ['周一', '周二', '周三', '周四', '周五'] as const

export function defaultWeekday(todayWeekday: number): Weekday {
  return Math.min(todayWeekday, weekdays.length - 1) as Weekday
}

export function phaseOf(snapshot: Snapshot): Phase {
  if (snapshot.activePunch) return 'active'
  return snapshot.today.completedSeconds > 0 ? 'rest' : 'idle'
}

export function logModel(snapshot: Snapshot) {
  const totals = snapshot.week.map(day => day.completedSeconds + day.runningSeconds)
  const scaleSeconds = Math.max(1, ...totals, snapshot.averageSeconds ?? 0)
  return {
    averageRatio: snapshot.averageSeconds === null ? null : snapshot.averageSeconds / scaleSeconds,
    days: snapshot.week.map((day, index) => ({ ...day, ratio: totals[index] / scaleSeconds })),
  }
}

export function formatDuration(seconds: number): string {
  const tenths = Math.round(seconds / 360)
  return `${(tenths / 10).toFixed(1)} 小时`
}

export function windowSize(panel: Panel) {
  if (panel === 'log') return { width: 184, height: 288 }
  if (panel === 'details') return { width: 304, height: 374 }
  return { width: 184, height: 122 }
}

export function clockTime(ms: number, timezone: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).format(ms)
}
