import { readAttendance, type AttendanceDay } from './stats'

export function observeAttendance(
  page: Window,
  publish: (days: AttendanceDay[]) => void,
  accepts: (url: string) => boolean,
  waitForProfile: () => Promise<void> | undefined = () => undefined,
) {
  const publishResponse = (url: string, payload: unknown) => {
    if (!accepts(url)) return
    const days = readAttendance(payload)
    if (days) publish(days)
  }
  const observeFetchResponse = (response: Response) => {
    try {
      if (response.ok && accepts(response.url)) {
        void response.clone().json().then(data => publishResponse(response.url, data)).catch(() => undefined)
      }
    } catch {
      return
    }
  }
  const originalFetch = page.fetch
  if (typeof originalFetch === 'function') {
    page.fetch = function(this: Window, ...args: Parameters<Window['fetch']>) {
      const result: ReturnType<Window['fetch']> = Reflect.apply(originalFetch, this, args)
      const waiting = waitForProfile()
      if (waiting) {
        return result.then(async response => {
          await waiting
          observeFetchResponse(response)
          return response
        })
      }
      void result.then(observeFetchResponse, () => undefined)
      return result
    }
  }

  const xhr = (page as Window & typeof globalThis).XMLHttpRequest?.prototype
  if (xhr) {
    const originalSend = xhr.send
    xhr.send = function(this: XMLHttpRequest, ...args: Parameters<XMLHttpRequest['send']>) {
      const readResponse = (url: string) => {
        try {
          if (this.status < 200 || this.status >= 300 || !accepts(url)) return
          if (this.responseType === 'json') publishResponse(url, this.response)
          if (!this.responseType || this.responseType === 'text') publishResponse(url, JSON.parse(this.responseText))
        } catch {
          return
        }
      }
      const onLoadEnd = () => {
        const url = this.responseURL
        const waiting = waitForProfile()
        if (!waiting) readResponse(url)
        else void waiting.then(() => {
          if (this.readyState === 4 && this.responseURL === url) readResponse(url)
        })
      }
      this.addEventListener('loadend', onLoadEnd, { once: true })
      try {
        return Reflect.apply(originalSend, this, args)
      } catch (error) {
        this.removeEventListener('loadend', onLoadEnd)
        throw error
      }
    }
  }
}
