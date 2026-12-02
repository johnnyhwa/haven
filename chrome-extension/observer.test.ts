import { expect, it, vi } from 'vitest'
import { observeAttendance } from './observer'

const endpoint = 'https://records.example.test/records/day'
const accepts = (url: string) => url.split('?', 1)[0] === endpoint
const payload = {
  status: 0,
  code: 200,
  data: [{ scheduleDate: '2026-12-01', workLength: 12.88, badge: 'discarded' }],
}
const records = [{ scheduleDate: '2026-12-01', workLength: 12.88 }]

class FakeXhr extends EventTarget {
  status = 200
  responseURL = endpoint
  responseType = ''
  responseText = JSON.stringify(payload)
  response = payload
  sends = 0

  send(body: unknown) {
    this.sends += 1
    return body
  }
}

it('observes only the target fetch response without issuing a request or consuming its body', async () => {
  const response = new Response(JSON.stringify(payload))
  Object.defineProperty(response, 'url', { value: `${endpoint}?view=daily` })
  const original = Promise.resolve(response)
  const upstream = vi.fn(() => original)
  const page = { fetch: upstream } as unknown as Window
  const publish = vi.fn()
  observeAttendance(page, publish, accepts)
  expect(upstream).not.toHaveBeenCalled()
  expect(page.fetch('page-owned request')).toBe(original)
  expect(await (await original).json()).toEqual(payload)
  await vi.waitFor(() => expect(publish).toHaveBeenCalledExactlyOnceWith(records))
  expect(upstream).toHaveBeenCalledExactlyOnceWith('page-owned request')

  const unrelated = new Response(JSON.stringify(payload))
  Object.defineProperty(unrelated, 'url', { value: `${endpoint}/other` })
  const clone = vi.spyOn(unrelated, 'clone')
  upstream.mockResolvedValueOnce(unrelated)
  await page.fetch('unrelated request')
  expect(clone).not.toHaveBeenCalled()
})

it('waits for the local matching rule before handing an early response to the page', async () => {
  const response = new Response(JSON.stringify(payload))
  Object.defineProperty(response, 'url', { value: endpoint })
  const upstream = vi.fn(async () => response)
  const page = { fetch: upstream } as unknown as Window
  const publish = vi.fn()
  let resolve!: () => void
  const promise = new Promise<void>(done => { resolve = done })
  let configured = false
  observeAttendance(page, publish, url => configured && accepts(url), () => configured ? undefined : promise)
  const pageReads = page.fetch('page-owned request').then(original => original.json())
  await Promise.resolve()
  expect(publish).not.toHaveBeenCalled()
  configured = true
  resolve()
  expect(await pageReads).toEqual(payload)
  await vi.waitFor(() => expect(publish).toHaveBeenCalledExactlyOnceWith(records))
  expect(upstream).toHaveBeenCalledTimes(1)
})

it('reads already-completed XHR text or JSON without replaying the send or reusing old listeners', () => {
  const page = { XMLHttpRequest: FakeXhr } as unknown as Window
  const publish = vi.fn()
  observeAttendance(page, publish, accepts)
  const request = new FakeXhr()
  expect(request.sends).toBe(0)
  expect(request.send('body')).toBe('body')
  request.dispatchEvent(new Event('loadend'))
  expect(request.sends).toBe(1)
  expect(publish).toHaveBeenCalledExactlyOnceWith(records)

  request.responseType = 'json'
  request.send(null)
  request.dispatchEvent(new Event('loadend'))
  expect(request.sends).toBe(2)
  expect(publish.mock.calls).toEqual([[records], [records]])

  request.responseURL = 'https://records.example.test/other'
  request.send(null)
  request.dispatchEvent(new Event('loadend'))
  expect(publish).toHaveBeenCalledTimes(2)
})
