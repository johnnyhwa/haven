import { expect, it } from 'vitest'
import { availablePeriods, readAttendance, summarize, todayInShanghai } from './stats'

const response = {
  status: 0,
  code: 200,
  data: [
    { scheduleDate: '2026-11-30', workLength: 1, badge: 'discarded' },
    { scheduleDate: '2026-11-30', workLength: 10.02, badge: 'discarded' },
    { scheduleDate: '2026-12-01', workLength: 12.88 },
    { scheduleDate: '2026-12-02', workLength: null },
    { scheduleDate: '2026-12-03', workLength: 100 },
    { scheduleDate: '2026-11-28', workLength: 0.33, scheduleName: '休息' },
    { scheduleDate: '2026-11-29', workLength: 0 },
    { scheduleDate: '2026-11-31', workLength: 100 },
    { scheduleDate: '2026-11-23', workLength: '9' },
  ],
}

it('keeps only valid dates and numeric hours, using the last row for a date', () => {
  expect(readAttendance(response)).toEqual([
    { scheduleDate: '2026-11-30', workLength: 10.02 },
    { scheduleDate: '2026-12-01', workLength: 12.88 },
    { scheduleDate: '2026-12-02', workLength: null },
    { scheduleDate: '2026-12-03', workLength: 100 },
    { scheduleDate: '2026-11-28', workLength: 0.33 },
    { scheduleDate: '2026-11-29', workLength: 0 },
  ])
  expect(readAttendance({ ...response, code: 403 })).toBeNull()
  expect(readAttendance({ ...response, data: [] })).toEqual([])
})

it('calculates Shanghai calendar weeks and months from positive hours without future dates', () => {
  const today = todayInShanghai(new Date('2026-12-01T16:02:00Z'))
  const days = readAttendance(response)!
  expect(today).toBe('2026-12-02')
  expect(summarize(days, 'week', today, today)).toMatchObject({
    start: '2026-11-30', end: '2026-12-06', average: '11.45', count: 2, covered: 3,
  })
  expect(summarize(days, 'month', today, today)).toMatchObject({
    start: '2026-12-01', end: '2026-12-31', average: '12.88', count: 1, covered: 2,
  })
  expect(summarize(days, 'week', '2026-11-29', today)).toMatchObject({
    average: '0.33', count: 1, covered: 2,
  })
  expect(summarize([], 'month', today, today)).toMatchObject({ average: null, count: 0, covered: 0 })
  expect(availablePeriods(days, 'week', today)).toEqual(['2026-11-30', '2026-11-23'])
  expect(availablePeriods(days, 'month', today)).toEqual(['2026-12-01', '2026-11-01'])
})
