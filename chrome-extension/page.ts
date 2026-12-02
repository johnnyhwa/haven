import { observeAttendance } from './observer'
import {
  ATTENDANCE_MESSAGE, PROFILE_MESSAGE, READY_MESSAGE, doesProfileMatchFrame, doesProfileMatchPage,
  isAttendanceSandbox, readProfile, type Profile,
} from './profile'

const root = window.top
if (root) {
  let profile: Profile | null = null
  let awaitingProfile = true
  let resolveProfile!: () => void
  const waiting = new Promise<void>(resolve => { resolveProfile = resolve })
  const settle = () => {
    awaitingProfile = false
    resolveProfile()
  }
  const timeout = window.setTimeout(settle, 150)
  window.addEventListener('message', event => {
    if (event.source !== window || event.origin !== window.location.origin ||
      event.data?.type !== PROFILE_MESSAGE) return
    profile = readProfile(event.data.profile)
    window.clearTimeout(timeout)
    settle()
  })
  window.postMessage({ type: READY_MESSAGE }, window.location.origin)

  const wrap = (source: Window, matches: (profile: Profile) => boolean) => observeAttendance(
    source,
    days => {
      if (profile) {
        root.postMessage({ type: ATTENDANCE_MESSAGE, endpoint: profile.endpoint, days }, new URL(profile.page).origin)
      }
    },
    url => profile !== null && url.split(/[?#]/, 1)[0] === profile.endpoint && matches(profile),
    () => awaitingProfile ? waiting : undefined,
  )

  if (root === window) {
    wrap(window, configured => doesProfileMatchPage(window.location, configured))
    const observed = new WeakSet<object>()
    document.addEventListener('load', event => {
      const iframe = event.target
      if (!(iframe instanceof HTMLIFrameElement) || !isAttendanceSandbox(iframe, profile ?? undefined)) return
      try {
        const child = iframe.contentWindow as (Window & typeof globalThis) | null
        if (!child || child.origin !== window.location.origin) return
        const prototype = child.XMLHttpRequest?.prototype
        if (!prototype || observed.has(prototype)) return
        observed.add(prototype)
        wrap(child, configured => doesProfileMatchPage(window.location, configured) &&
          isAttendanceSandbox(iframe, configured))
      } catch {
        return
      }
    }, true)
  } else {
    wrap(window, configured => {
      if (!doesProfileMatchFrame(window.location, configured)) return false
      const pageOrigin = new URL(configured.page).origin
      const ancestors = window.location.ancestorOrigins
      return ancestors[ancestors.length - 1] === pageOrigin &&
        (pageOrigin !== window.location.origin || doesProfileMatchPage(root.location, configured))
    })
  }
}
