import { describe, expect, it } from 'vitest'
import { clockTime, formatDuration, logModel, phaseOf, windowSize } from './view'
import type { Snapshot } from './api'

const day = (state: Snapshot['today']['state'], completedSeconds = 0, runningSeconds = 0) =>
  ({ state, completedSeconds, runningSeconds })
const snapshot: Snapshot = {
  timezone: 'Asia/Shanghai',
  weekKey: '2026-11-30',
  nextWeekStartMs: Date.now() + 60_000,
  todayWeekday: 2,
  skin: 'boat',
  today: day('active', 28_800, 7_200),
  week: [
    day('complete', 28_800),
    day('missing'),
    day('active', 28_800, 7_200),
    day('future'),
    day('future'),
  ],
  averageSeconds: 28_800,
  activePunch: { id: 7, startMs: 1000, endMs: null },
  activeWeekday: 2,
  staleOpen: false,
}

describe('shared desktop view', () => {
  it('places average and daily marks on the same scale', () => {
    expect(logModel(snapshot).averageRatio).toBeCloseTo(28_800 / 36_000)
    expect(logModel(snapshot).days.map(item => item.state)).toEqual(['complete', 'missing', 'active', 'future', 'future'])
    expect(logModel({ ...snapshot, averageSeconds: null }).averageRatio).toBeNull()
  })

  it('keeps working state regardless of the selected skin', () => {
    expect(phaseOf({ ...snapshot, skin: 'inn' })).toBe('active')
    expect(phaseOf({ ...snapshot, activePunch: null })).toBe('rest')
  })

  it('defers rounding until details and uses compact window sizes', () => {
    expect(formatDuration(28_810)).toBe('8.0 小时')
    expect(formatDuration(26_928)).toBe('7.5 小时')
    expect(formatDuration(27_180)).toBe('7.6 小时')
    expect(windowSize('closed')).toEqual({ width: 184, height: 122 })
    expect(windowSize('details').width).toBeGreaterThan(windowSize('closed').width)
  })

  it('opens an edit with system-zone hours, minutes and seconds but no date', () => {
    expect(clockTime(Date.parse('2026-12-02T01:00:01.123Z'), 'Asia/Shanghai')).toBe('09:00:01')
  })
})
