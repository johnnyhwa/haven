import type { api, SavePunch, SkinId, Snapshot, Weekday } from './api'
import type { Panel } from './view'

export function createController(backend: typeof api, initial: Snapshot) {
  let snapshot = initial
  let panel: Panel = 'closed'
  let writing = false
  let revision = 0

  async function write(action: () => Promise<Snapshot>) {
    if (writing) return
    writing = true
    revision++
    try {
      snapshot = await action()
    } finally {
      writing = false
    }
  }

  return {
    snapshot: () => snapshot,
    panel: () => panel,
    setPanel: (next: Panel) => { panel = next },
    togglePunch: () => write(snapshot.activePunch ? backend.stop : backend.start),
    setSkin: (skin: SkinId) => write(() => backend.setSkin(skin)),
    savePunch: (input: SavePunch) => write(() => backend.save(input)),
    dayRecords: (weekday: Weekday) => backend.dayRecords(weekday),
    async refresh() {
      if (writing) return
      const request = ++revision
      const next = await backend.snapshot()
      if (request === revision) snapshot = next
    },
  }
}
