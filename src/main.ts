import { invoke } from '@tauri-apps/api/core'
import { api, messageOf, type DeletePunch, type HistoryWeek, type SavePunch, type SkinId, type Weekday, type WeekRecord } from './api'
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
      <div class="log-head"><h2 id="details-title">本周明细</h2>
        <select id="record-week" aria-label="选择记录周"><option value="">本周</option></select>
        <button id="back" type="button">返回日志</button>
      </div>
      <div class="summary"><span id="today-total"></span><span id="week-total"></span></div>
      <p id="zone"></p>
      <div class="record-tools" id="record-tools"><label>查看 <select id="record-day" aria-label="选择本周工作日">
        ${weekdays.map((day, index) => `<option value="${index}">${day}</option>`).join('')}
      </select></label><button id="add" type="button">补记</button></div>
      <ul id="records"></ul>
      <div id="delete-prompt" role="group" aria-labelledby="delete-message" hidden>
        <p id="delete-message"></p>
        <div class="form-actions"><button id="delete-confirm" type="button">确认删除</button><button id="delete-cancel" type="button">取消</button></div>
      </div>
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
  const recordWeek = get<HTMLSelectElement>('record-week')
  const recordDay = get<HTMLSelectElement>('record-day')
  const recordList = get('records')
  const add = get<HTMLButtonElement>('add')
  const deletePrompt = get('delete-prompt')
  const deleteConfirm = get<HTMLButtonElement>('delete-confirm')
  const form = get<HTMLFormElement>('edit')
  const start = Array.from(get('start').querySelectorAll('input'))
  const end = Array.from(get('end').querySelectorAll('input'))
  const save = get<HTMLButtonElement>('save')
  const dayButtons = Array.from(root.querySelectorAll<HTMLButtonElement>('.day'))
  let editing: Omit<SavePunch, 'startTime' | 'endTime'> | null = null
  let pendingDelete: { input: DeletePunch, trigger: HTMLButtonElement } | null = null
  let busy = false
  let recordRequest = 0
  let historyRequest = 0
  let history: HistoryWeek[] = []
  let nextWeekStart = 0
  let rolloverTimer = 0
  let lastScene = ''
  let returnFocus: HTMLElement = detailsButton
  for (const id of skinIds) picker.add(new Option(skins[id].title, id))

  function errorMessage(error?: unknown) {
    notice.hidden = error === undefined
    notice.textContent = error === undefined ? '' : messageOf(error)
  }

  function render() {
    const snapshot = controller.snapshot()
    const historical = selectedHistory()
    if (snapshot.nextWeekStartMs !== nextWeekStart) {
      nextWeekStart = snapshot.nextWeekStartMs
      window.clearTimeout(rolloverTimer)
      rolloverTimer = window.setTimeout(() => void refresh(), Math.max(1, nextWeekStart - Date.now()))
    }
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
    const average = historical ? historical.averageSeconds : snapshot.averageSeconds
    const period = historical ? '该周' : '本周'
    get('week-total').textContent = average === null ? `${period}暂无完整工作日` : `${period}平均 ${formatDuration(average)}`
    get('details-title').textContent = historical ? '历史明细' : '本周明细'
    get('record-tools').hidden = add.hidden = Boolean(historical)
    recordWeek.disabled = busy || history.length === 0
    Array.from(recordDay.options).forEach((option, index) => {
      option.disabled = index > snapshot.todayWeekday
    })
    const selected = selectedDay()
    const day = snapshot.week[selected]
    if (historical) {
      get('today-total').textContent = `${historical.records.length} 条记录 · 仅查看`
    } else if (day) {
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
    picker.disabled = punch.disabled = save.disabled = deleteConfirm.disabled = recordWeek.disabled = recordDay.disabled = true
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
      picker.disabled = punch.disabled = save.disabled = deleteConfirm.disabled = recordDay.disabled = false
      recordWeek.disabled = history.length === 0
      busy = false
    }
  }

  function selectedDay() {
    return Number(recordDay.value) as Weekday
  }

  function selectedHistory() {
    return history.find(week => week.weekKey === recordWeek.value)
  }

  function closeDelete(restoreFocus = false) {
    if (restoreFocus) pendingDelete?.trigger.focus()
    pendingDelete = null
    deletePrompt.hidden = true
  }

  function displayForm(record?: WeekRecord) {
    if (busy || selectedHistory()) return
    closeDelete()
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
    const historical = selectedHistory()
    recordList.replaceChildren()
    if (historical) {
      const date = new Intl.DateTimeFormat('en-US', { timeZone: timezone, month: '2-digit', day: '2-digit' })
      const timestamp = (time: number) => `${date.format(time)} ${clockTime(time, timezone)}`
      for (const entry of historical.records) {
        const item = document.createElement('li')
        item.textContent = `${timestamp(entry.startMs)} → ${entry.endMs === null ? '未结束' : timestamp(entry.endMs)}`
        recordList.append(item)
      }
      return
    }
    const weekday = selectedDay()
    const { weekKey } = controller.snapshot()
    try {
      const entries = await controller.dayRecords(weekday)
      if (request !== recordRequest) return
      if (!entries.length) {
        const empty = document.createElement('li')
        empty.textContent = '这一天还没有记录。'
        recordList.append(empty)
      }
      for (const entry of entries) {
        const item = document.createElement('li')
        const text = document.createElement('span')
        const actions = document.createElement('span')
        actions.className = 'record-actions'
        const crosses = entry.editWeekday !== entry.endWeekday
        const startDay = crosses && entry.editWeekday !== null ? `${weekdays[entry.editWeekday]} ` : ''
        const endDay = crosses && entry.endWeekday !== null ? `${weekdays[entry.endWeekday]} ` : ''
        text.textContent = `${startDay}${clockTime(entry.startMs, timezone)} → ${entry.endMs === null ? '未结束' : endDay + clockTime(entry.endMs, timezone)}`
        item.append(text)
        if (entry.editWeekday !== null) {
          const button = document.createElement('button')
          button.type = 'button'
          button.textContent = entry.endMs === null ? '补结束' : '修改'
          button.onclick = () => displayForm(entry)
          actions.append(button)
        }
        const remove = document.createElement('button')
        remove.type = 'button'
        remove.dataset.delete = ''
        remove.textContent = '删除'
        remove.setAttribute('aria-label', `删除记录 ${text.textContent}`)
        remove.onclick = () => {
          if (busy) return
          const { id, startMs, endMs } = entry
          pendingDelete = { input: { id, startMs, endMs, weekday, weekKey, timezone }, trigger: remove }
          form.hidden = true
          errorMessage()
          get('delete-message').textContent = endMs === null
            ? '删除整条记录，并停止这段正在进行的计时？'
            : '删除整条记录？此操作无法撤销。'
          deletePrompt.hidden = false
          deleteConfirm.focus()
        }
        actions.append(remove)
        item.append(actions)
        recordList.append(item)
      }
    } catch (error) {
      if (request === recordRequest) errorMessage(error)
    }
  }

  async function loadHistory() {
    const request = ++historyRequest
    try {
      const weeks = await controller.recentWeeks()
      if (request !== historyRequest) return
      const previous = recordWeek.value
      history = weeks
      recordWeek.replaceChildren(new Option('本周', ''), ...history.map(week => new Option(`${week.weekKey} 起`, week.weekKey)))
      recordWeek.value = history.some(week => week.weekKey === previous) ? previous : ''
      render()
      if (previous) void loadRecords()
    } catch (error) {
      if (request === historyRequest) errorMessage(error)
    }
  }

  function showDetails(weekday: Weekday, trigger: HTMLElement, record?: WeekRecord) {
    returnFocus = trigger
    recordWeek.value = ''
    recordDay.value = String(weekday)
    form.hidden = true
    setPanel('details')
    void loadRecords()
    void loadHistory()
    if (record) displayForm(record)
    else recordDay.focus()
  }

  function backToLog() {
    recordRequest++
    historyRequest++
    form.hidden = true
    closeDelete()
    setPanel('log')
    const target = returnFocus.hidden ? detailsButton : returnFocus
    target.focus()
  }

  async function refresh() {
    if (document.hidden || busy) return
    try {
      const before = controller.snapshot()
      await controller.refresh()
      const after = controller.snapshot()
      if (controller.panel() === 'details' && (before.weekKey !== after.weekKey || before.timezone !== after.timezone)) {
        if (!form.hidden || pendingDelete) errorMessage('系统时区或所在周已变化，请重新选择记录。')
        form.hidden = true
        closeDelete()
        recordWeek.value = ''
        recordDay.value = String(defaultWeekday(after.todayWeekday))
        history = []
        recordWeek.replaceChildren(new Option('本周', ''))
        void loadRecords()
        void loadHistory()
      }
      render()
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
  add.onclick = () => displayForm()
  get('cancel').onclick = () => {
    form.hidden = true
    errorMessage()
    get('add').focus()
  }
  deleteConfirm.onclick = () => {
    if (!pendingDelete) return
    const { input } = pendingDelete
    void mutate(async () => {
      await controller.deletePunch(input)
      closeDelete()
      recordDay.focus()
      void loadRecords()
      void loadHistory()
    })
  }
  get('delete-cancel').onclick = () => closeDelete(true)
  recordWeek.onchange = recordDay.onchange = () => {
    form.hidden = true
    closeDelete()
    errorMessage()
    render()
    void loadRecords()
  }
  form.onsubmit = event => {
    event.preventDefault()
    if (form.hidden || !editing || !form.reportValidity()) return
    const timeOf = (inputs: HTMLInputElement[]) => inputs.map(input => input.value.padStart(2, '0')).join(':')
    const input = { ...editing, startTime: timeOf(start), endTime: timeOf(end) }
    void mutate(async () => {
      await controller.savePunch(input)
      form.hidden = true
      void loadRecords()
      void loadHistory()
    })
  }
  window.addEventListener('focus', () => void refresh())
  document.addEventListener('visibilitychange', () => void refresh())
  window.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return
    if (pendingDelete) {
      closeDelete(true)
    } else if (!form.hidden) {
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
