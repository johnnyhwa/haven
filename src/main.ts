import { invoke } from '@tauri-apps/api/core'
import { api, messageOf, type SavePunch, type SkinId, type Weekday, type WeekRecord } from './api'
import { createController } from './controller'
import { skinIds, skins } from './skins/catalog'
import { paint } from './skins/scenes'
import { clockTime, defaultWeekday, formatDuration, logModel, phaseOf, weekdays, windowSize, type Panel } from './view'

const root = document.querySelector<HTMLElement>('#app')!
const labels = { complete: '已记录', missing: '未记录', future: '未到', active: '进行中' }

function timeFields(kind: 'start' | 'end', label: string) {
  return `<fieldset id="${kind}">
    <legend id="${kind}-legend">${label}</legend>
    ${['时', '分', '秒'].map((unit, index) => `<label><input type="number" inputmode="numeric" min="0" max="${index === 0 ? 23 : 59}" step="1" aria-label="${label}${unit}" required>${unit}</label>`).join('')}
  </fieldset>`
}

async function boot() {
  root.textContent = '正在读本地记录…'
  let initial
  try {
    initial = await api.snapshot()
  } catch (error) {
    const retry = document.createElement('button')
    retry.textContent = '重新读取'
    retry.onclick = () => void boot()
    root.replaceChildren(document.createTextNode(messageOf(error)), retry)
    return
  }
  const controller = createController(api, initial)
  root.innerHTML = `
    <section id="widget" aria-label="桌面小窗">
      <div id="scene"><canvas width="144" height="84" role="img"></canvas></div>
      <header data-tauri-drag-region>
        <select id="skin" aria-label="切换皮肤"></select>
        <span id="status" aria-live="polite"></span>
        <button id="hide" type="button" aria-label="隐藏小窗">−</button>
      </header>
      <footer>
        <button id="punch" class="primary" type="button"></button>
        <button id="toggle-log" type="button" aria-controls="log" aria-expanded="false"></button>
      </footer>
    </section>
    <section id="log" aria-labelledby="log-title" hidden>
      <div class="log-head"><h2 id="log-title"></h2><button id="open-details" type="button">明细</button></div>
      <div class="duration-line"><span id="log-today"></span><span id="log-average"></span></div>
      <div id="plot">
        ${weekdays.map(day => `<button class="day" type="button"><span>${day}</span><span class="channel"><span class="mark"></span></span></button>`).join('')}
        <span id="average-line" aria-hidden="true"></span>
      </div>
      <div class="legend"><span id="mark-label"></span><span id="average-label">本周平均</span></div>
      <button id="fix-open" type="button" hidden>有跨日记录，补填结束时间</button>
    </section>
    <section id="details" aria-labelledby="details-title" hidden>
      <div class="log-head"><h2 id="details-title">本周明细</h2><button id="back" type="button">返回日志</button></div>
      <div class="summary"><span id="today-total"></span><span id="week-total"></span></div>
      <p id="zone"></p>
      <div class="record-tools"><label>查看 <select id="record-day" aria-label="选择本周工作日">
        ${weekdays.map((day, index) => `<option value="${index}">${day}</option>`).join('')}
      </select></label><button id="add" type="button">补记</button></div>
      <ul id="records"></ul>
      <form id="edit" hidden>
        ${timeFields('start', '开始')}
        ${timeFields('end', '结束')}
        <div class="form-actions"><button id="save" type="submit" class="primary">保存</button><button id="cancel" type="button">取消</button></div>
      </form>
    </section>
    <p id="notice" role="alert" hidden></p>
  `
  const get = <T extends HTMLElement>(id: string) => root.querySelector<T>(`#${id}`)!
  const picker = get<HTMLSelectElement>('skin')
  const status = get('status')
  const canvas = root.querySelector('canvas')!
  const punch = get<HTMLButtonElement>('punch')
  const logToggle = get<HTMLButtonElement>('toggle-log')
  const detailsButton = get<HTMLButtonElement>('open-details')
  const fixOpen = get<HTMLButtonElement>('fix-open')
  const notice = get('notice')
  const recordDay = get<HTMLSelectElement>('record-day')
  const recordList = get('records')
  const form = get<HTMLFormElement>('edit')
  const start = Array.from(get('start').querySelectorAll('input'))
  const end = Array.from(get('end').querySelectorAll('input'))
  const save = get<HTMLButtonElement>('save')
  const dayButtons = Array.from(root.querySelectorAll<HTMLButtonElement>('.day'))
  let editing: Omit<SavePunch, 'startTime' | 'endTime'> | null = null
  let busy = false
  let recordRequest = 0
  let lastScene = ''
  let returnFocus: HTMLElement = detailsButton
  for (const id of skinIds) picker.add(new Option(skins[id].title, id))

  function errorMessage(error?: unknown) {
    notice.hidden = error === undefined
    notice.textContent = error === undefined ? '' : messageOf(error)
  }

  function render() {
    const snapshot = controller.snapshot()
    const skin = skins[snapshot.skin]
    const phase = phaseOf(snapshot)
    const panel = controller.panel()
    root.dataset.skin = snapshot.skin
    get('widget').hidden = panel === 'details'
    get('log').hidden = panel !== 'log'
    get('details').hidden = panel !== 'details'
    picker.value = snapshot.skin
    status.textContent = phase === 'idle' ? '待出发' : skin[phase]
    canvas.setAttribute('aria-label', `${skin.title} · ${status.textContent}`)
    const sceneKey = `${snapshot.skin}:${phase}`
    if (lastScene !== sceneKey) paint(canvas, snapshot.skin, phase)
    lastScene = sceneKey
    punch.textContent = phase === 'active' ? skin.stop : skin.start
    logToggle.textContent = skin.log
    logToggle.setAttribute('aria-expanded', String(panel === 'log'))
    get('log-title').textContent = skin.log
    get('mark-label').textContent = skin.mark
    get('zone').textContent = `系统时区：${snapshot.timezone}`
    const { today } = snapshot
    get('log-today').textContent = `今日 ${formatDuration(today.completedSeconds + today.runningSeconds)}`
    get('log-average').textContent = snapshot.averageSeconds === null
      ? '周均 —'
      : `周均 ${formatDuration(snapshot.averageSeconds)}`
    get('log-average').title = snapshot.averageSeconds === null ? '本周暂无完整工作日' : '仅统计本周已完成的工作日'
    get('week-total').textContent = snapshot.averageSeconds === null
      ? '本周暂无完整工作日'
      : `本周平均 ${formatDuration(snapshot.averageSeconds)}`
    Array.from(recordDay.options).forEach((option, index) => {
      option.disabled = index > snapshot.todayWeekday
    })
    const selected = selectedDay()
    const day = snapshot.week[selected]
    if (day) {
      const duration = formatDuration(day.completedSeconds + day.runningSeconds)
      const live = day.state === 'active' && selected === snapshot.todayWeekday ? ' · 进行中' : ''
      get('today-total').textContent = `${weekdays[selected]}累计 ${duration}${live}`
    }
    const model = logModel(snapshot)
    const mean = get('average-line')
    mean.hidden = model.averageRatio === null
    mean.style.setProperty('--ratio', String(model.averageRatio ?? 0))
    get('average-label').hidden = mean.hidden
    model.days.forEach((day, index) => {
      const button = dayButtons[index]
      const label = day.state === 'active' && index !== snapshot.todayWeekday ? '待补' : labels[day.state]
      button.dataset.state = day.state
      button.disabled = day.state === 'future'
      button.setAttribute('aria-label', `${weekdays[index]} ${label}`)
      button.title = label
      button.style.setProperty('--ratio', String(day.ratio))
    })
    fixOpen.hidden = !snapshot.staleOpen || snapshot.activeWeekday === null
  }

  function setPanel(panel: Panel) {
    controller.setPanel(panel)
    render()
    void invoke('resize_panel', windowSize(panel)).catch(errorMessage)
  }

  async function mutate(action: () => Promise<void>, animate = false) {
    if (busy) return
    busy = true
    picker.disabled = punch.disabled = save.disabled = true
    errorMessage()
    try {
      await action()
      render()
      if (animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        canvas.animate([{ opacity: 0.65 }, { opacity: 1 }], { duration: 180 })
      }
    } catch (error) {
      render()
      errorMessage(error)
    } finally {
      picker.disabled = punch.disabled = save.disabled = false
      busy = false
    }
  }

  function selectedDay() {
    return Number(recordDay.value) as Weekday
  }

  function displayForm(record?: WeekRecord) {
    const { timezone, weekKey } = controller.snapshot()
    const weekday = record?.editWeekday ?? selectedDay()
    const endDay = record?.endWeekday ?? weekday
    editing = { id: record?.id ?? null, weekday, timezone, weekKey }
    get('start-legend').textContent = `开始 · ${weekdays[weekday]}`
    get('end-legend').textContent = `结束 · ${weekdays[endDay]}`
    const setTime = (inputs: HTMLInputElement[], value: number | null) => {
      const parts = value === null ? ['', '', '00'] : clockTime(value, timezone).split(':')
      inputs.forEach((input, index) => { input.value = parts[index] })
    }
    setTime(start, record?.startMs ?? null)
    setTime(end, record?.endMs ?? null)
    form.hidden = false
    const target = record?.endMs === null ? end : start
    target[0]?.focus()
  }

  async function loadRecords() {
    const request = ++recordRequest
    const { timezone } = controller.snapshot()
    try {
      const entries = await controller.dayRecords(selectedDay())
      if (request !== recordRequest) return
      recordList.replaceChildren()
      if (!entries.length) {
        const empty = document.createElement('li')
        empty.textContent = '这一天还没有记录。'
        recordList.append(empty)
      }
      for (const entry of entries) {
        const item = document.createElement('li')
        const text = document.createElement('span')
        const button = document.createElement('button')
        const crosses = entry.editWeekday !== entry.endWeekday
        const startDay = crosses && entry.editWeekday !== null ? `${weekdays[entry.editWeekday]} ` : ''
        const endDay = crosses && entry.endWeekday !== null ? `${weekdays[entry.endWeekday]} ` : ''
        text.textContent = `${startDay}${clockTime(entry.startMs, timezone)} → ${entry.endMs === null ? '未结束' : endDay + clockTime(entry.endMs, timezone)}`
        item.append(text)
        if (entry.editWeekday !== null) {
          button.textContent = entry.endMs === null ? '补结束' : '修改'
          button.onclick = () => displayForm(entry)
          item.append(button)
        }
        recordList.append(item)
      }
    } catch (error) {
      if (request === recordRequest) errorMessage(error)
    }
  }

  function showDetails(weekday: Weekday, trigger: HTMLElement, record?: WeekRecord) {
    returnFocus = trigger
    recordDay.value = String(weekday)
    form.hidden = true
    setPanel('details')
    void loadRecords()
    if (record) displayForm(record)
    else recordDay.focus()
  }

  function backToLog() {
    form.hidden = true
    setPanel('log')
    const target = returnFocus.hidden ? detailsButton : returnFocus
    target.focus()
  }

  async function refresh() {
    if (document.hidden || busy) return
    try {
      const before = controller.snapshot()
      await controller.refresh()
      render()
      const after = controller.snapshot()
      if (controller.panel() === 'details' && (before.weekKey !== after.weekKey || before.timezone !== after.timezone)) {
        if (form.hidden) {
          recordDay.value = String(defaultWeekday(after.todayWeekday))
          void loadRecords()
        } else {
          errorMessage('系统时区或所在周已变化，请取消后重新编辑。')
        }
      }
    } catch (error) {
      errorMessage(error)
    }
  }

  picker.onchange = () => { void mutate(() => controller.setSkin(picker.value as SkinId)) }
  punch.onclick = () => { void mutate(controller.togglePunch, true) }
  logToggle.onclick = () => setPanel(controller.panel() === 'closed' ? 'log' : 'closed')
  get('hide').onclick = () => { void invoke('hide_widget').catch(errorMessage) }
  detailsButton.onclick = () => showDetails(defaultWeekday(controller.snapshot().todayWeekday), detailsButton)
  dayButtons.forEach((button, index) => {
    button.onclick = () => showDetails(index as Weekday, button)
  })
  fixOpen.onclick = () => {
    const { activePunch, activeWeekday } = controller.snapshot()
    if (activePunch && activeWeekday !== null) {
      showDetails(activeWeekday, fixOpen, { ...activePunch, editWeekday: activeWeekday, endWeekday: null })
    }
  }
  get('back').onclick = backToLog
  get('add').onclick = () => displayForm()
  get('cancel').onclick = () => {
    form.hidden = true
    errorMessage()
    get('add').focus()
  }
  recordDay.onchange = () => {
    form.hidden = true
    render()
    void loadRecords()
  }
  form.onsubmit = event => {
    event.preventDefault()
    if (!editing || !form.reportValidity()) return
    const timeOf = (inputs: HTMLInputElement[]) => inputs.map(input => input.value.padStart(2, '0')).join(':')
    const input = { ...editing, startTime: timeOf(start), endTime: timeOf(end) }
    void mutate(async () => {
      await controller.savePunch(input)
      form.hidden = true
      void loadRecords()
    })
  }
  window.addEventListener('focus', () => void refresh())
  document.addEventListener('visibilitychange', () => void refresh())
  window.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return
    if (!form.hidden) {
      form.hidden = true
      get('add').focus()
    } else if (controller.panel() === 'details') backToLog()
    else if (controller.panel() === 'log') {
      setPanel('closed')
      logToggle.focus()
    }
  })
  window.setInterval(() => void refresh(), 30_000)
  render()
}

void boot()
