import type { SkinId } from '../src/api'
import { getProfile } from './browser'
import { createPanel, isSkinId } from './panel'
import {
  ATTENDANCE_MESSAGE, PROFILE_KEY, PROFILE_MESSAGE, READY_MESSAGE, doesProfileMatchFrame,
  doesProfileMatchPage, readProfile, type Profile,
} from './profile'
import { normalizeDays, todayInShanghai } from './stats'

const skinPreference = 'havenAttendanceSkin'
const storage = chrome.storage.local
const topLevel = window.top === window
let profile: Profile | null = null
let loadedProfile = false
let skinChanged = false
let panel: ReturnType<typeof createPanel> | undefined

function saveSkin(skin: SkinId) {
  skinChanged = true
  void storage.set({ [skinPreference]: skin }).catch(() => undefined)
}

function syncRoute() {
  if (!topLevel) return
  if (!profile || !doesProfileMatchPage(window.location, profile)) {
    panel?.host.remove()
    panel?.update(null)
    return
  }
  if (!panel) {
    panel = createPanel(document, todayInShanghai, saveSkin)
    void storage.get(skinPreference).then(values => {
      const skin = values[skinPreference]
      if (!skinChanged && isSkinId(skin)) panel?.setSkin(skin)
    }).catch(() => undefined)
  }
  if (!panel.host.isConnected) document.documentElement?.append(panel.host)
  panel.refresh()
}

function isAttendanceSource(event: MessageEvent, configured: Profile) {
  const origin = window.location.origin
  if (event.origin === origin && event.source === window) return true
  if (!configured.frame || event.origin !== new URL(configured.frame).origin) return false
  const source = event.source as WindowProxy | null
  if (!source || source === window || source.top !== window) return false
  try {
    return event.origin !== origin || doesProfileMatchFrame(source.location, configured)
  } catch {
    return false
  }
}

function publishProfile() {
  if (!loadedProfile) return
  const matching = profile && (topLevel
    ? new URL(profile.page).origin === window.location.origin
    : doesProfileMatchFrame(window.location, profile))
  window.postMessage({ type: PROFILE_MESSAGE, profile: matching ? profile : null }, window.location.origin)
}

function updateProfile(value: Profile | null) {
  profile = value
  loadedProfile = true
  panel?.update(null)
  publishProfile()
  syncRoute()
}

window.addEventListener('message', event => {
  if (event.data?.type === READY_MESSAGE && event.origin === window.location.origin && event.source === window) {
    publishProfile()
    return
  }
  if (!topLevel || !profile || !doesProfileMatchPage(window.location, profile) ||
    event.data?.type !== ATTENDANCE_MESSAGE || event.data.endpoint !== profile.endpoint ||
    !isAttendanceSource(event, profile)) return
  const days = normalizeDays(event.data.days)
  if (!days) return
  syncRoute()
  panel?.update(days)
})
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && PROFILE_KEY in changes) updateProfile(readProfile(changes[PROFILE_KEY].newValue))
})
void getProfile().then(value => {
  if (!loadedProfile) updateProfile(value)
}, () => updateProfile(null))

if (topLevel) {
  window.addEventListener('hashchange', syncRoute)
  window.addEventListener('popstate', syncRoute)
  window.addEventListener('pageshow', syncRoute)
  const navigation = (window as Window & { navigation?: EventTarget }).navigation
  navigation?.addEventListener('currententrychange', syncRoute)
  document.addEventListener('DOMContentLoaded', syncRoute, { once: true })
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) syncRoute()
  })
}
