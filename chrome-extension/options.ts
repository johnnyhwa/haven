import { getProfile, replaceRegistration, restoreRegistration } from './browser'
import { PROFILE_KEY, makeProfile, registrationScope } from './profile'

const form = document.querySelector<HTMLFormElement>('#settings')!
const page = document.querySelector<HTMLInputElement>('#page')!
const endpoint = document.querySelector<HTMLInputElement>('#endpoint')!
const frame = document.querySelector<HTMLInputElement>('#frame')!
const advanced = document.querySelector<HTMLDetailsElement>('#advanced')!
const status = document.querySelector<HTMLElement>('#status')!
const clear = document.querySelector<HTMLButtonElement>('#clear')!
const save = form.querySelector<HTMLButtonElement>('.save')!

function setBusy(busy: boolean) {
  clear.disabled = busy
  save.disabled = busy
}

async function releaseSiteAccess(origins: string[]) {
  const released = await Promise.all(origins.map(async origin => {
    const permission = { origins: [origin] }
    try {
      await chrome.permissions.remove(permission)
      return !await chrome.permissions.contains(permission)
    } catch {
      return false
    }
  }))
  return released.every(Boolean)
}

void getProfile().then(profile => {
  if (!profile) { status.textContent = '尚未配置站点。'; return }
  page.value = profile.page
  endpoint.value = profile.endpoint
  frame.value = profile.frame ?? ''
  advanced.open = Boolean(profile.frame)
  status.textContent = '站点设置已保存在本机。'
}).catch(() => { status.textContent = '无法读取本机设置，请重新打开此页面。' })

form.addEventListener('submit', event => {
  event.preventDefault()
  const profile = makeProfile(page.value, endpoint.value, frame.value.trim())
  if (!profile) { status.textContent = '请输入完整的 HTTPS 地址，不要包含账号或密码。'; return }
  const { origins } = registrationScope(profile)
  setBusy(true)
  void chrome.permissions.request({ origins }).then(async granted => {
    if (!granted) { status.textContent = '未授权，站点设置未变更。'; return }
    const previous = await getProfile()
    const obsolete = previous ? registrationScope(previous).origins.filter(origin => !origins.includes(origin)) : []
    await chrome.storage.local.set({ [PROFILE_KEY]: profile })
    try {
      await replaceRegistration(profile)
    } catch (error) {
      if (previous) await chrome.storage.local.set({ [PROFILE_KEY]: previous })
      else await chrome.storage.local.remove(PROFILE_KEY)
      await restoreRegistration()
      const acquired = origins.filter(origin => !previous || !registrationScope(previous).origins.includes(origin))
      await releaseSiteAccess(acquired)
      throw error
    }
    const released = await releaseSiteAccess(obsolete)
    page.value = profile.page
    endpoint.value = profile.endpoint
    frame.value = profile.frame ?? ''
    status.textContent = released ? '设置已保存，请在浏览器中重新加载下潜页。'
      : '设置已保存。旧站点的浏览器权限未能撤销，但扩展已停止在旧站点运行。'
  }).catch(() => { status.textContent = '保存失败，请检查站点权限后重试。' }).finally(() => setBusy(false))
})

clear.addEventListener('click', () => {
  setBusy(true)
  void (async () => {
    const previous = await getProfile()
    await chrome.storage.local.remove(PROFILE_KEY)
    await replaceRegistration(null)
    const released = await releaseSiteAccess(previous ? registrationScope(previous).origins : [])
    form.reset()
    advanced.open = false
    status.textContent = released ? '已清除站点设置。'
      : '已清除站点设置。浏览器未允许撤销旧权限，但扩展已停止读取。'
  })().catch(() => { status.textContent = '清除未完成，请重试。' }).finally(() => setBusy(false))
})
