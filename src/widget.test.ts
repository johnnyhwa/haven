import { expect, it, vi } from 'vitest'
import type { Snapshot } from './api'

const invoke = vi.hoisted(() => vi.fn())
vi.mock('@tauri-apps/api/core', () => ({ invoke }))

it('keeps one record across skins and retains a rejected correction', async () => {
  const today: Snapshot['today'] = {
    state: 'missing', completedSeconds: 0, runningSeconds: 0,
  }
  const initial: Snapshot = {
    skin: 'boat', timezone: 'Asia/Shanghai', weekKey: '2026-11-30', todayWeekday: 2,
    nextWeekStartMs: Date.now() + 60_000,
    today, activePunch: null, activeWeekday: null, staleOpen: false,
    week: Array.from({ length: 5 }, () => today), averageSeconds: null,
  }
  let snapshot = initial
  invoke.mockImplementation(async (command: string, args?: { skin: Snapshot['skin'] }) => {
    if (command === 'start_punch') {
      const active = { ...today, state: 'active' as const, runningSeconds: 1800 }
      snapshot = { ...snapshot, activePunch: { id: 1, startMs: 1000, endMs: null }, activeWeekday: 2,
        today: active, week: snapshot.week.map((day, index) => index === 2 ? active : day) }
    }
    if (command === 'set_skin') snapshot = { ...snapshot, skin: args!.skin }
    if (command === 'end_punch') {
      const complete = { ...today, state: 'complete' as const, completedSeconds: 3600 }
      snapshot = { ...snapshot, activePunch: null, activeWeekday: null, averageSeconds: 3600,
        today: complete, week: snapshot.week.map((day, index) => index === 2 ? complete : day) }
    }
    if (command === 'save_punch') throw { message: '这段时间和已有记录重叠。' }
    return command === 'day_records' || command === 'recent_weeks' ? [] : snapshot
  })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  document.body.innerHTML = '<main id="app"></main>'
  const get = <T extends HTMLElement>(id: string) => document.querySelector<T>(`#${id}`)!

  await import('./main')
  await vi.waitFor(() => expect(get('punch').textContent).toBe('下潜'))
  expect(get('widget').textContent).not.toContain('小时')
  get('punch').click()
  await vi.waitFor(() => expect(get('status').textContent).toBe('潜水中'))
  get('toggle-log').click()
  expect(get('log-today').textContent).toBe('今日 0.5 小时')
  expect(get('log-average').textContent).toBe('周均 —')
  const select = get<HTMLSelectElement>('skin')
  expect([...select.options].slice(-5).map(option => option.text)).toEqual([
    'Dota 2', '黑神话：悟空', '宇宙环游', '沙滩日落', '大阪夜景',
  ])
  select.value = 'wukong'
  select.dispatchEvent(new Event('change'))
  await vi.waitFor(() => expect(get('status').textContent).toBe('探山中'))
  select.value = 'farm'
  select.dispatchEvent(new Event('change'))
  await vi.waitFor(() => expect(get('status').textContent).toBe('在田里'))
  expect(invoke.mock.calls.filter(([command]) => command === 'start_punch')).toHaveLength(1)
  get('punch').click()
  await vi.waitFor(() => expect(get('status').textContent).toBe('已回屋'))
  expect(get('log').hidden).toBe(false)
  expect(get('log-today').textContent).toBe('今日 1.0 小时')
  expect(get('log-average').textContent).toBe('周均 1.0 小时')
  get('open-details').click()
  expect(get('today-total').textContent).toBe('周三累计 1.0 小时')
  const weekday = get<HTMLSelectElement>('record-day')
  expect([...weekday.options].map(option => [option.text, option.disabled])).toEqual([
    ['周一', false], ['周二', false], ['周三', false], ['周四', true], ['周五', true],
  ])
  expect(document.querySelector('input[type="date"], input[type="datetime-local"]')).toBeNull()
  expect(get('details').textContent).not.toContain('2026-12-02')
  get('add').click()
  const setTimes = (group: string, values: string[]) => {
    get(group).querySelectorAll('input').forEach((input, index) => { input.value = values[index] })
  }
  setTimes('start', ['9', '8', '7'])
  setTimes('end', ['10', '9', '8'])
  get('edit').dispatchEvent(new Event('submit', { cancelable: true }))
  await vi.waitFor(() => expect(get('notice').textContent).toContain('重叠'))
  expect(get('edit').hidden).toBe(false)
  expect(invoke).toHaveBeenCalledWith('save_punch', { input: {
    id: null, weekday: 2, timezone: 'Asia/Shanghai', weekKey: '2026-11-30',
    startTime: '09:08:07', endTime: '10:09:08',
  } })
  expect(get('start').querySelector('input')?.value).toBe('9')
})
