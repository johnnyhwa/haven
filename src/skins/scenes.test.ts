import { expect, it } from 'vitest'
import type { Phase } from '../view'
import { skinIds } from './catalog'
import type { SkinId } from '../api'
import { paint } from './scenes'

function drawScene(skin: SkinId, phase: Phase) {
  const rectangles: { color: string; left: number; top: number; width: number; height: number }[] = []
  const context = {
    fillStyle: '',
    fillRect(left: number, top: number, width: number, height: number) {
      rectangles.push({ color: context.fillStyle, left, top, width, height })
    },
  }
  paint({ getContext: () => context } as unknown as HTMLCanvasElement, skin, phase)
  return rectangles
}

it.each<Phase>(['idle', 'active', 'rest'])('keeps the boat below the header in the %s scene', phase => {
  const art = drawScene('boat', phase)
  const boat = art.filter(rect => ['#263852', '#53414a', '#54495a', '#c66e56'].includes(rect.color))
  expect(boat.length).toBeGreaterThan(0)
  expect(Math.min(...boat.map(rect => rect.top))).toBeGreaterThanOrEqual(20)
})

it('keeps the diver between the surface and the footer', () => {
  const art = drawScene('boat', 'active')
  const water = art.find(rect => rect.color === '#a8e0d1')!
  const diver = art.filter(rect => rect.color === '#edab52')
  expect(diver.length).toBeGreaterThan(0)
  expect(Math.min(...diver.map(rect => rect.top))).toBeGreaterThan(water.top)
  expect(Math.max(...diver.map(rect => rect.top + rect.height))).toBeLessThanOrEqual(64)
})

const themes = ['dota', 'wukong', 'space', 'sunset', 'osaka'] as const

it.each(themes)('offers %s with three distinct pixel scenes', skin => {
  expect(skinIds).toContain(skin)
  const phases: Phase[] = ['idle', 'active', 'rest']
  const scenes = phases.map(phase => JSON.stringify(drawScene(skin, phase)))
  expect(new Set(scenes).size).toBe(3)
})

it('draws a different idle scene for every skin', () => {
  const scenes = skinIds.map(skin => JSON.stringify(drawScene(skin, 'idle')))
  expect(new Set(scenes).size).toBe(10)
})
