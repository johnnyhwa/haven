import { expect, it, vi } from 'vitest'
import type { Snapshot } from './api'

const invoke = vi.hoisted(() => vi.fn())
vi.mock('@tauri-apps/api/core', () => ({ invoke }))

it('resets current details on Monday, shows historical weeks and confirms single-record deletion', async () => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
  vi.setSystemTime(new Date('2026-12-06T23:59:50+08:00'))
  const missing = { state: 'missing', completedSeconds: 0, runningSeconds: 0 } as const
  const complete = { ...missing, state: 'complete', completedSeconds: 3600 } as const
  const friday = { id: 1, startMs: Date.parse('2026-12-04T09:00:00+08:00'),
    endMs: Date.parse('2026-12-04T10:00:00+08:00'), editWeekday: 4, endWeekday: 4 }
  const monday = { id: 2, startMs: Date.parse('2026-12-07T09:00:00+08:00'),
    endMs: Date.parse('2026-12-07T10:00:00+08:00'), editWeekday: 0, endWeekday: 0 }
  const sundayState: Snapshot = {
    skin: 'boat', timezone: 'Asia/Shanghai', weekKey: '2026-11-30', todayWeekday: 6,
    nextWeekStartMs: Date.parse('2026-12-07T00:00:00+08:00'), today: missing, week: [missing, missing, missing, missing, complete],
    averageSeconds: 3600, activePunch: null, activeWeekday: null, staleOpen: false,
  }
  const mondayState: Snapshot = { ...sundayState, weekKey: '2026-12-07', todayWeekday: 0,
    nextWeekStartMs: Date.parse('2026-12-14T00:00:00+08:00'), week: Array(5).fill(missing), averageSeconds: null }
  let snapshot = sundayState
  let mondayRecords = [] as typeof monday[]
  invoke.mockImplementation(async (command: string) => {
    if (command === 'day_records') return snapshot === sundayState ? [friday] : mondayRecords
    if (command === 'recent_weeks') return snapshot === sundayState ? [] : [{
      weekKey: sundayState.weekKey, records: [friday], averageSeconds: 3600,
    }]
    if (command === 'delete_punch') {
      mondayRecords = []
      snapshot = mondayState
    }
    return snapshot
  })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  document.body.innerHTML = '<main id="app"></main>'
  const get = <T extends HTMLElement>(id: string) => document.querySelector<T>(`#${id}`)!
  const remove = () => get('records').querySelector<HTMLButtonElement>('[data-delete]')!

  await import('./main')
  await vi.waitFor(() => expect(get('punch').textContent).toBe('下潜'))
  get('toggle-log').click()
  get('open-details').click()
  await vi.waitFor(() => expect(get('records').textContent).toContain('09:00:00'))
  snapshot = mondayState
  await vi.advanceTimersByTimeAsync(10_000)
  await vi.waitFor(() => expect(get('records').textContent).toContain('还没有记录'))
  expect(get('week-total').textContent).toBe('本周暂无完整工作日')
  expect(get<HTMLSelectElement>('record-day').value).toBe('0')

  const week = get<HTMLSelectElement>('record-week')
  await vi.waitFor(() => expect([...week.options].map(option => option.value)).toContain('2026-11-30'))
  week.value = '2026-11-30'
  week.dispatchEvent(new Event('change'))
  expect(get('records').textContent).toContain('12/04')
  expect(get('week-total').textContent).toBe('该周平均 1.0 小时')
  expect(get('add').hidden).toBe(true)
  expect(remove()).toBeNull()

  snapshot = { ...mondayState, today: complete, week: [complete, ...mondayState.week.slice(1)], averageSeconds: 3600 }
  mondayRecords = [monday]
  window.dispatchEvent(new Event('focus'))
  await vi.waitFor(() => expect(get('log-average').textContent).toBe('周均 1.0 小时'))
  week.value = ''
  week.dispatchEvent(new Event('change'))
  await vi.waitFor(() => expect(remove()).not.toBeNull())
  remove().click()
  get('delete-cancel').click()
  expect(invoke.mock.calls.some(([command]) => command === 'delete_punch')).toBe(false)
  remove().click()
  get('delete-confirm').click()
  await vi.waitFor(() => expect(get('records').textContent).toContain('还没有记录'))
  expect(invoke).toHaveBeenCalledWith('delete_punch', { input: {
    id: monday.id, startMs: monday.startMs, endMs: monday.endMs, weekday: 0,
    timezone: 'Asia/Shanghai', weekKey: '2026-12-07',
  } })
  expect(get('week-total').textContent).toBe('本周暂无完整工作日')
})
