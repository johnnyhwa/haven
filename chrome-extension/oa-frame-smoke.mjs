import assert from 'node:assert/strict'
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const { chromium } = await import(process.argv[2] ?? 'playwright')
const scratch = await mkdtemp(join(tmpdir(), 'haven-oa-frame-'))
const extension = join(scratch, 'extension')
const outer = 'https://portal.example.test/portal'
const frame = 'https://portal.example.test/embedded'
const endpoint = 'https://records.example.test/api/daily'
const route = '#/attendance?view=home'
const frameScript = `
  const request = new XMLHttpRequest()
  request.open('GET', '${endpoint}')
  request.onload = () => {
    document.body.dataset.received = JSON.parse(request.responseText).data.length
  }
  request.send()`
const frameBody = `<!doctype html><body><script>${frameScript}</script>`
const sandbox = `<!doctype html><body><script>
  const frame = document.createElement('iframe')
  frame.name = 'attendance'
  frame.setAttribute('data-wujie-flag', '')
  frame.src = URL.createObjectURL(new Blob(['<!doctype html><html><head></head><body></body></html>'], { type: 'text/html' }))
  document.body.append(frame)
  const child = frame.contentWindow
  const initial = child.document
  function startSandbox() {
    if (child.document === initial) {
      setTimeout(startSandbox, 1)
      return
    }
    child.document.open()
    child.document.close()
    child.history.replaceState(null, '', '${frame}#/')
    const script = child.document.createElement('script')
    script.textContent = ${JSON.stringify(frameScript)}
    child.document.body.append(script)
  }
  setTimeout(startSandbox, 1)
</script>`
const today = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Shanghai', month: '2-digit', day: '2-digit', year: 'numeric',
}).format(new Date())
const requests = []
let context

try {
  await cp(join(import.meta.dirname, 'dist'), extension, { recursive: true })
  const manifestPath = join(extension, 'manifest.json')
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'))
  assert.equal(manifest.host_permissions, undefined)
  assert.equal(manifest.content_scripts, undefined)
  await writeFile(manifestPath, JSON.stringify({ ...manifest, host_permissions: ['https://portal.example.test/*'] }))

  context = await chromium.launchPersistentContext(join(scratch, 'profile'), {
    channel: 'chromium',
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
  })
  await context.route('https://**/*', async route => {
    const url = route.request().url()
    requests.push(url)
    if (url === outer) {
      return route.fulfill({ contentType: 'text/html', body: `<iframe name="attendance" src="${frame}"></iframe>` })
    }
    if (url === `${outer}?sandbox=blob`) return route.fulfill({ contentType: 'text/html', body: sandbox })
    if (url === frame) return route.fulfill({ contentType: 'text/html', body: frameBody })
    if (url === endpoint) {
      return route.fulfill({
        headers: { 'Access-Control-Allow-Origin': new URL(outer).origin },
        json: { status: 0, code: 200, data: [{ scheduleDate: today, workLength: 10.25 }] },
      })
    }
    return route.abort('blockedbyclient')
  })
  const page = context.pages()[0]
  const serviceWorker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker')
  const extensionOrigin = serviceWorker.url().split('/').slice(0, 3).join('/')
  await page.goto(`${outer}${route}`)
  assert.equal(await page.locator('#haven-attendance-widget').count(), 0)
  assert.deepEqual(await serviceWorker.evaluate(() => chrome.scripting.getRegisteredContentScripts()), [])

  const options = await context.newPage()
  await options.goto(`${extensionOrigin}/options.html`)
  await options.getByRole('status').filter({ hasText: '尚未配置站点。' }).waitFor()
  const setupRequests = requests.length
  await options.getByLabel('考勤页面地址').fill(`${outer}?token=discard${route}`)
  await options.getByLabel('考勤接口地址').fill(`${endpoint}?token=discard`)
  await options.getByText('高级：独立子框架').click()
  await options.getByLabel('独立考勤子框架地址').fill(frame)
  await options.getByRole('button', { name: '保存并授权' }).click()
  await options.getByRole('status').filter({ hasText: '设置已保存' }).waitFor()
  assert.equal(requests.length, setupRequests)
  assert.equal(await options.getByLabel('考勤页面地址').inputValue(), `${outer}#/attendance`)
  assert.equal(await options.getByLabel('考勤接口地址').inputValue(), endpoint)
  const installed = await serviceWorker.evaluate(() => chrome.scripting.getRegisteredContentScripts())
  assert.equal(installed.length, 2)
  for (const script of installed) {
    assert.deepEqual([...script.matches].sort(), [`${outer}*`, `${frame}*`].sort())
  }

  for (const [entry, expected] of [[outer, [outer, frame, endpoint]], [`${outer}?sandbox=blob`, [`${outer}?sandbox=blob`, endpoint]]]) {
    if (entry !== outer) {
      await options.getByLabel('独立考勤子框架地址').fill('')
      await options.getByRole('button', { name: '保存并授权' }).click()
      await options.getByRole('status').filter({ hasText: '设置已保存' }).waitFor()
    }
    requests.length = 0
    if (entry === outer) await page.reload()
    else await page.goto(`${entry}${route}`)
    await page.frameLocator('iframe[name="attendance"]').locator('body[data-received="1"]').waitFor({ state: 'attached', timeout: 4000 })
    await page.locator('#haven-attendance-widget #average').filter({ hasText: /^10\.25$/ }).waitFor({ timeout: 4000 })
    await page.getByRole('button', { name: '月', exact: true }).click()
    assert.equal(await page.locator('#average').textContent(), '10.25')
    assert.deepEqual(requests, expected)
  }
  await options.getByRole('button', { name: '清除设置' }).click()
  const clearStatus = options.getByRole('status').filter({ hasText: /清除/ })
  await clearStatus.waitFor({ timeout: 4000 })
  assert.match(await clearStatus.textContent(), /已清除站点设置.*扩展已停止读取/)
  await page.locator('#haven-attendance-widget').waitFor({ state: 'detached' })
  assert.deepEqual(await serviceWorker.evaluate(() => chrome.scripting.getRegisteredContentScripts()), [])
  assert.deepEqual(await serviceWorker.evaluate(() => chrome.storage.local.get('havenAttendanceProfile')), {})
} finally {
  await context?.close()
  await rm(scratch, { force: true, recursive: true })
}
