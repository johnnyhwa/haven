import { PROFILE_KEY, readProfile, registrationScope, type Profile } from './profile'

type Script = {
  id: string
  matches: string[]
  js: string[]
  runAt: 'document_start'
  world: 'ISOLATED' | 'MAIN'
  allFrames: boolean
  persistAcrossSessions: boolean
}

declare global {
  const chrome: {
    storage: {
      local: {
        get(key: string): Promise<Record<string, unknown>>
        set(values: Record<string, unknown>): Promise<void>
        remove(key: string): Promise<void>
      }
      onChanged: {
        addListener(listener: (changes: Record<string, { newValue?: unknown }>, area: string) => void): void
      }
    }
    permissions: {
      contains(filter: { origins: string[] }): Promise<boolean>
      request(filter: { origins: string[] }): Promise<boolean>
      remove(filter: { origins: string[] }): Promise<boolean>
      onRemoved: { addListener(listener: () => void): void }
    }
    scripting: {
      getRegisteredContentScripts(filter: { ids: string[] }): Promise<Script[]>
      registerContentScripts(scripts: Script[]): Promise<void>
      unregisterContentScripts(filter: { ids: string[] }): Promise<void>
    }
    runtime: { onInstalled: { addListener(listener: () => void): void } }
  }
}

const isolatedId = 'haven-attendance-isolated'
const mainId = 'haven-attendance-main'
const ids = [isolatedId, mainId]

export async function getProfile() {
  return readProfile((await chrome.storage.local.get(PROFILE_KEY))[PROFILE_KEY])
}

export async function replaceRegistration(profile: Profile | null) {
  const registered = await chrome.scripting.getRegisteredContentScripts({ ids })
  const matches = profile ? registrationScope(profile).matches : []
  const scope = [...matches].sort().join('\n')
  if (matches.length && registered.length === ids.length &&
    registered.every(script => [...script.matches].sort().join('\n') === scope)) return
  if (registered.length) {
    await chrome.scripting.unregisterContentScripts({ ids: registered.map(script => script.id) })
  }
  if (!matches.length) return
  const base = { matches, runAt: 'document_start', allFrames: true, persistAcrossSessions: true } as const
  await chrome.scripting.registerContentScripts([
    { ...base, id: isolatedId, js: ['content.js'], world: 'ISOLATED' },
    { ...base, id: mainId, js: ['page.js'], world: 'MAIN' },
  ])
}

export async function restoreRegistration() {
  const profile = await getProfile()
  if (profile && !await chrome.permissions.contains({ origins: registrationScope(profile).origins })) {
    await chrome.storage.local.remove(PROFILE_KEY)
    await replaceRegistration(null)
  } else {
    await replaceRegistration(profile)
  }
}
