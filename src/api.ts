import { invoke } from '@tauri-apps/api/core'
import type { SkinId } from './skins/catalog'

export type { SkinId } from './skins/catalog'
export type DayState = 'future' | 'missing' | 'active' | 'complete'
export type Weekday = 0 | 1 | 2 | 3 | 4

export interface DaySummary {
  state: DayState
  completedSeconds: number
  runningSeconds: number
}

export interface Punch {
  id: number
  startMs: number
  endMs: number | null
}

export interface WeekRecord extends Punch {
  editWeekday: Weekday | null
  endWeekday: Weekday | null
}

export interface WeekContext {
  timezone: string
  weekKey: string
}

export interface Snapshot extends WeekContext {
  nextWeekStartMs: number
  todayWeekday: number
  skin: SkinId
  today: DaySummary
  week: DaySummary[]
  averageSeconds: number | null
  activePunch: Punch | null
  activeWeekday: Weekday | null
  staleOpen: boolean
}

export interface SavePunch extends WeekContext {
  id: number | null
  weekday: Weekday
  startTime: string
  endTime: string
}

export interface DeletePunch extends Punch, WeekContext {
  weekday: Weekday
}

export interface HistoryWeek {
  weekKey: string
  records: Punch[]
  averageSeconds: number | null
}

export const api = {
  snapshot: () => invoke<Snapshot>('get_snapshot'),
  start: () => invoke<Snapshot>('start_punch'),
  stop: () => invoke<Snapshot>('end_punch'),
  save: (input: SavePunch) => invoke<Snapshot>('save_punch', { input }),
  remove: (input: DeletePunch) => invoke<Snapshot>('delete_punch', { input }),
  dayRecords: (weekday: Weekday, context: WeekContext) => invoke<WeekRecord[]>('day_records', { weekday, ...context }),
  recentWeeks: (context: WeekContext) => invoke<HistoryWeek[]>('recent_weeks', { ...context }),
  setSkin: (skin: SkinId) => invoke<Snapshot>('set_skin', { skin }),
}

export function messageOf(error: unknown): string {
  if (typeof error === 'string' && error) return error
  if (typeof error === 'object' && error && 'message' in error && typeof error.message === 'string') {
    return error.message
  }
  return '暂时无法读取或保存记录，请稍后重试。'
}
