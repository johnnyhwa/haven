import { expect, it, vi } from 'vitest'
import { createPanel } from './panel'

it('shows only averages, lets the user switch period and skin, and can collapse', () => {
  const paint = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  const saveSkin = vi.fn()
  const panel = createPanel(document, () => '2026-12-02', saveSkin)
  const shadow = panel.host.shadowRoot!
  const field = <ElementType extends HTMLElement>(id: string) => shadow.querySelector<ElementType>(`#${id}`)!
  expect(field('note').textContent).toBe('等待页面加载下潜数据')
  panel.update([
    { scheduleDate: '2026-11-30', workLength: 10.02 },
    { scheduleDate: '2026-12-01', workLength: 12.88 },
  ])
  expect(field('average').textContent).toBe('11.45')
  field('month').click()
  expect(field('average').textContent).toBe('12.88')
  field('previous').click()
  expect(field('average').textContent).toBe('10.02')
  const skin = field<HTMLSelectElement>('skin')
  expect([...skin.options].map(option => option.text)).toEqual(['潮汐小艇', '深海舷窗', '码头食堂', '田边小屋', '边境旅店'])
  skin.value = 'farm'
  skin.dispatchEvent(new Event('change'))
  expect(field('card').dataset.skin).toBe('farm')
  expect(saveSkin).toHaveBeenCalledExactlyOnceWith('farm')
  expect(paint).toHaveBeenCalledTimes(2)
  expect(field('average').textContent).toBe('10.02')
  expect(shadow.querySelector('form, input, textarea, a')).toBeNull()
  field('toggle').click()
  expect(field('content').hidden).toBe(true)
  expect(field('toggle').textContent).toBe('月均 10.02 小时')
  field('toggle').click()
  expect(field('content').hidden).toBe(false)
  paint.mockRestore()
})
