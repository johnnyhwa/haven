export type Profile = { page: string; endpoint: string; frame?: string }

export const PROFILE_KEY = 'havenAttendanceProfile'
export const PROFILE_MESSAGE = 'haven:attendance-profile:v1'
export const READY_MESSAGE = 'haven:attendance-ready:v1'
export const ATTENDANCE_MESSAGE = 'haven:attendance-rows:v2'

function parseHttps(value: unknown) {
  if (typeof value !== 'string') return null
  try {
    const url = new URL(value.trim())
    if (url.protocol !== 'https:' || url.username || url.password ||
      url.hostname.includes('*') || url.pathname.includes('*')) return null
    return url
  } catch {
    return null
  }
}

function address(url: URL) {
  return `${url.origin}${url.pathname}`
}

function route(url: Pick<Location, 'hash'>) {
  return url.hash.split('?', 1)[0]
}

export function makeProfile(pageInput: unknown, endpointInput: unknown, frameInput: unknown = ''): Profile | null {
  const page = parseHttps(pageInput)
  const endpoint = parseHttps(endpointInput)
  const frame = frameInput !== '' ? parseHttps(frameInput) : null
  if (!page || !endpoint || (frameInput !== '' && !frame)) return null
  return {
    page: address(page) + route(page),
    endpoint: address(endpoint),
    ...(frame ? { frame: address(frame) } : {}),
  }
}

export function readProfile(value: unknown) {
  if (!value || typeof value !== 'object') return null
  const profile = value as Partial<Profile>
  return makeProfile(profile.page, profile.endpoint, profile.frame)
}

export function doesProfileMatchPage(location: Pick<Location, 'origin' | 'pathname' | 'hash'>, profile: Profile) {
  return `${location.origin}${location.pathname}${route(location)}` === profile.page
}

export function doesProfileMatchFrame(location: Pick<Location, 'origin' | 'pathname'>, profile: Profile) {
  return `${location.origin}${location.pathname}` === profile.frame
}

export function isAttendanceSandbox(element: Element | null, profile?: Profile) {
  if (!element?.hasAttribute('data-wujie-flag')) return false
  const source = element.getAttribute('src')
  if (!profile) return source?.startsWith('blob:') ?? false
  const page = new URL(profile.page)
  const frameName = route(page).split('/').filter(Boolean).at(-1)
  return Boolean(frameName) && element.getAttribute('name') === frameName && (source?.startsWith(`blob:${page.origin}/`) ?? false)
}

export function registrationScope(profile: Profile) {
  const urls = [new URL(profile.page), ...(profile.frame ? [new URL(profile.frame)] : [])]
  return {
    origins: [...new Set(urls.map(url => `${url.protocol}//${url.hostname}/*`))],
    matches: [...new Set(urls.map(url => `${url.protocol}//${url.hostname}${url.pathname}*`))],
  }
}
