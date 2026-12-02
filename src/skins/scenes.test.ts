import { expect, it } from 'vitest'
import type { Phase } from '../view'
import { paint } from './scenes'

function drawBoat(phase: Phase) {
  const rectangles: { color: string; top: number; height: number }[] = []
  const context = {
    fillStyle: '',
    fillRect(_left: number, top: number, _width: number, height: number) {
      rectangles.push({ color: context.fillStyle, top, height })
    },
  }
  paint({ getContext: () => context } as unknown as HTMLCanvasElement, 'boat', phase)
  return rectangles
}

it.each<Phase>(['idle', 'active', 'rest'])('keeps the boat below the header in the %s scene', phase => {
  const art = drawBoat(phase)
  const boat = art.filter(rect => ['#263852', '#53414a', '#54495a', '#c66e56'].includes(rect.color))
  expect(boat.length).toBeGreaterThan(0)
  expect(Math.min(...boat.map(rect => rect.top))).toBeGreaterThanOrEqual(20)
})

it('keeps the diver between the surface and the footer', () => {
  const art = drawBoat('active')
  const water = art.find(rect => rect.color === '#a8e0d1')!
  const diver = art.filter(rect => rect.color === '#edab52')
  expect(diver.length).toBeGreaterThan(0)
  expect(Math.min(...diver.map(rect => rect.top))).toBeGreaterThan(water.top)
  expect(Math.max(...diver.map(rect => rect.top + rect.height))).toBeLessThanOrEqual(64)
})
