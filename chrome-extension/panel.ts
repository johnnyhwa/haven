import { baseSkins } from '../src/skins/catalog'
import { paint } from '../src/skins/scenes'
import { availablePeriods, summarize, type AttendanceDay, type Period } from './stats'
import styles from './panel.css?inline'

type SkinId = keyof typeof baseSkins

export function isSkinId(value: unknown): value is SkinId {
  return typeof value === 'string' && Object.hasOwn(baseSkins, value)
}

export function createPanel(document: Document, today: () => string, saveSkin: (skin: SkinId) => void) {
  const host = document.createElement('div')
  host.id = 'haven-attendance-widget'
  const shadow = host.attachShadow({ mode: 'open' })
  const template = document.createElement('template')
  template.innerHTML = `
    <section id="card" aria-label="归处 · 平均工时">
      <button id="toggle" type="button" aria-controls="content" aria-expanded="true">收起</button>
      <div id="content">
        <header><span class="brand">归处</span><span class="divider"></span><span>下潜日志</span></header>
        <div class="scene">
          <canvas width="144" height="84" aria-hidden="true"></canvas>
          <select id="skin" aria-label="切换皮肤"></select>
        </div>
        <div class="stats">
          <div class="toolbar">
            <h2>平均工时</h2>
            <div class="segmented" role="group" aria-label="统计维度">
              <button id="week" type="button" aria-pressed="true">周</button>
              <button id="month" type="button" aria-pressed="false">月</button>
            </div>
          </div>
          <div class="range">
            <button id="previous" type="button" aria-label="上一时段">‹</button>
            <span id="range"></span>
            <button id="next" type="button" aria-label="下一时段">›</button>
          </div>
          <div class="result" role="status">
            <div class="metric"><strong id="average">—</strong><span id="unit" hidden>小时</span></div>
            <p id="note"></p>
          </div>
        </div>
        <footer>仅根据此页已加载的下潜计算</footer>
      </div>
    </section>`
  const Sheet = document.defaultView?.CSSStyleSheet
  if (Sheet && typeof Sheet.prototype.replaceSync === 'function') {
    const sheet = new Sheet()
    sheet.replaceSync(styles)
    shadow.adoptedStyleSheets = [sheet]
  } else {
    const style = document.createElement('style')
    style.textContent = styles
    shadow.append(style)
  }
  shadow.append(template.content)

  const field = <ElementType extends HTMLElement = HTMLElement>(id: string) =>
    shadow.querySelector<ElementType>(`#${id}`)!
  const skinPicker = field<HTMLSelectElement>('skin')
  const previous = field<HTMLButtonElement>('previous')
  const next = field<HTMLButtonElement>('next')
  const toggle = field<HTMLButtonElement>('toggle')
  const content = field('content')
  const canvas = shadow.querySelector('canvas')!
  let days: readonly AttendanceDay[] | null = null
  let period: Period = 'week'
  let selected: string | undefined
  let collapsed = false

  const render = () => {
    const date = today()
    const periods = availablePeriods(days ?? [], period, date)
    const index = selected ? Math.max(0, periods.indexOf(selected)) : 0
    const summary = summarize(days ?? [], period, periods[index], date)
    previous.disabled = index >= periods.length - 1
    next.disabled = index === 0
    field('week').setAttribute('aria-pressed', String(period === 'week'))
    field('month').setAttribute('aria-pressed', String(period === 'month'))
    field('range').textContent = period === 'week' ? `${summary.start} 至 ${summary.end}` : `${summary.start.slice(0, 4)} 年 ${Number(summary.start.slice(5, 7))} 月`
    field('average').textContent = summary.average ?? '—'
    field('unit').hidden = summary.average === null
    field('note').textContent = summary.count ? `计入 ${summary.count} 天` : days === null
      ? '等待页面加载下潜数据' : summary.covered ? '该时段没有可计入的工时' : '页面未加载该时段'
    toggle.textContent = collapsed ? `${period === 'week' ? '周均' : '月均'} ${summary.average ? `${summary.average} 小时` : '—'}` : '收起'
    toggle.setAttribute('aria-expanded', String(!collapsed))
    toggle.title = collapsed ? '展开归处' : '收起归处'
    content.hidden = collapsed
  }

  const move = (offset: number) => {
    const periods = availablePeriods(days ?? [], period, today())
    const index = selected ? Math.max(0, periods.indexOf(selected)) : 0
    const target = periods[index + offset]
    if (!target) return
    selected = index + offset === 0 ? undefined : target
    render()
  }
  for (const dimension of ['week', 'month'] as const) {
    field(dimension).addEventListener('click', () => {
      if (period === dimension) return
      period = dimension
      selected = undefined
      render()
    })
  }
  previous.addEventListener('click', () => move(1))
  next.addEventListener('click', () => move(-1))
  toggle.addEventListener('click', () => {
    collapsed = !collapsed
    render()
  })

  const setSkin = (skin: SkinId) => {
    skinPicker.value = skin
    field('card').dataset.skin = skin
    paint(canvas, skin, 'rest')
  }
  for (const [id, skin] of Object.entries(baseSkins)) {
    const option = document.createElement('option')
    option.value = id
    option.textContent = skin.title
    skinPicker.append(option)
  }
  skinPicker.addEventListener('change', () => {
    if (!isSkinId(skinPicker.value)) return
    setSkin(skinPicker.value)
    saveSkin(skinPicker.value)
  })
  setSkin('boat')
  render()

  return {
    host,
    setSkin,
    update(data: readonly AttendanceDay[] | null) {
      days = data
      if (!data || (selected && !availablePeriods(data, period, today()).includes(selected))) selected = undefined
      render()
    },
    refresh: render,
  }
}
