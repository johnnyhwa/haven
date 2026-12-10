import { expect, it, vi } from 'vitest'
import { createController } from './controller'
import type { Snapshot } from './api'

const state: Snapshot = {
  skin: 'boat',
  timezone: 'Asia/Shanghai',
  weekKey: '2026-11-30',
  nextWeekStartMs: Date.now() + 60_000,
  todayWeekday: 2,
  today: { state: 'active', completedSeconds: 0, runningSeconds: 8 },
  week: [],
  activePunch: { id: 1, startMs: 1000, endMs: null },
  activeWeekday: 2,
  averageSeconds: 28_800,
  staleOpen: false,
}

const makeBackend = () => ({
  snapshot: vi.fn().mockResolvedValue(state),
  start: vi.fn().mockResolvedValue(state),
  stop: vi.fn().mockResolvedValue({ ...state, activePunch: null }),
  setSkin: vi.fn().mockResolvedValue({ ...state, skin: 'inn' }),
  save: vi.fn().mockResolvedValue(state),
  remove: vi.fn().mockResolvedValue(state),
  dayRecords: vi.fn().mockResolvedValue([]),
  recentWeeks: vi.fn().mockResolvedValue([]),
})

it('does not change the running punch or panel when reskinning', async () => {
  const controller = createController(makeBackend(), state)
  controller.setPanel('log')
  await controller.setSkin('inn')
  expect(controller.snapshot()).toMatchObject({ skin: 'inn', activePunch: state.activePunch, averageSeconds: 28_800 })
  expect(controller.panel()).toBe('log')
})

it('coalesces repeated clicks and preserves state when stop fails', async () => {
  const backend = makeBackend()
  backend.stop.mockRejectedValue({ message: '记录未保存' })
  const controller = createController(backend, state)
  const pending = controller.togglePunch()
  const duplicate = controller.togglePunch()
  await expect(pending).rejects.toMatchObject({ message: '记录未保存' })
  await duplicate
  expect(backend.stop).toHaveBeenCalledTimes(1)
  expect(controller.snapshot().activePunch).toEqual(state.activePunch)
})

it('does not replace a newly written snapshot with a stale read', async () => {
  const backend = makeBackend()
  let finish = (_value: Snapshot) => {}
  backend.snapshot.mockImplementation(() => new Promise<Snapshot>(resolve => { finish = resolve }))
  const controller = createController(backend, state)
  const refresh = controller.refresh()
  await controller.togglePunch()
  finish(state)
  await refresh
  expect(controller.snapshot().activePunch).toBeNull()
})
