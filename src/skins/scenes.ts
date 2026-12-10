import type { SkinId } from '../api'
import type { Phase } from '../view'
import { ancientRiver, mountainTemple, orbitalJourney, osakaNight, sunsetBeach } from './journeys'

export type Draw = (left: number, top: number, width: number, height: number, color: string) => void

function pixels(canvas: HTMLCanvasElement): Draw | undefined {
  const art = canvas.getContext('2d')
  if (!art) return
  art.imageSmoothingEnabled = false
  return (left, top, width, height, color) => {
    art.fillStyle = color
    art.fillRect(left, top, width, height)
  }
}

function fish(rect: Draw, left: number, top: number, color: string) {
  rect(left + 2, top, 5, 5, color)
  rect(left + 1, top + 1, 7, 3, color)
  rect(left + 8, top + 1, 1, 3, color)
  rect(left + 2, top + 1, 1, 1, '#182942')
}

function diver(rect: Draw, left: number, top: number) {
  rect(left + 2, top + 5, 18, 6, '#101b32')
  rect(left + 9, top + 1, 10, 8, '#101b32')
  rect(left + 11, top + 2, 7, 6, '#edab52')
  rect(left + 15, top + 3, 4, 4, '#f6d080')
  rect(left + 16, top + 4, 3, 2, '#326479')
  rect(left + 5, top + 5, 7, 4, '#d08056')
  rect(left + 5, top + 3, 6, 3, '#a0c5ba')
  rect(left, top + 6, 3, 2, '#edab52')
  rect(left + 15, top + 9, 6, 2, '#edab52')
  rect(left + 13, top - 4, 2, 1, '#98dacf')
  rect(left + 16, top - 8, 1, 2, '#98dacf')
  rect(left + 14, top - 13, 2, 2, '#98dacf')
}

function sea(rect: Draw, phase: Phase, sonar: boolean) {
  const active = phase === 'active'
  const top = sonar ? 0 : 37
  const palette = sonar
    ? ['#2e5973', '#254a6a', '#233e60', '#242f52', '#202743', '#1a203a']
    : ['#32879c', '#276e87', '#265878', '#224366', '#1b324e']
  rect(0, 0, 144, 84, active ? '#86c5bc' : '#636b93')
  palette.forEach((color, index) => rect(0, top + index * 15, 144, 15, color))
  for (let fleck = 0; fleck < 48; fleck++) {
    rect((fleck * 53 + fleck * fleck) % 143, top + 3 + (fleck * 11) % (75 - top), 2, 1, '#42768b')
  }
  for (let left = 0; left < 144; left += 8) {
    const height = 74 + left % 5
    rect(left, height, 8, 10, '#182e48')
    if (left % 3 === 0) {
      rect(left + 2, height - 6, 2, 7, '#427b82')
      rect(left, height - 4, 3, 2, '#427b82')
    }
  }
  if (sonar) {
    for (let band = 1; band < 5; band++) {
      rect(band * 29, 0, 1, 84, '#456881')
      rect(0, band * 16, 144, 1, '#405571')
    }
    if (active) {
      for (let ray = 0; ray < 18; ray++) rect(71 + ray * 4, 43 - ray, 4, 3 + ray * 2, '#507f91')
      diver(rect, 50, 38)
      fish(rect, 112, 41, '#d5b38b')
    } else {
      rect(0, 12, 144, 1, '#add7ca')
      diver(rect, 67, 14)
    }
    fish(rect, 18, 28, '#87b0ad')
    return
  }
  rect(0, top - 10, 144, 10, active ? '#a6cdc2' : '#8189a5')
  rect(0, top, 144, 1, '#a8e0d1')
  rect(13, top - 12, 17, 2, '#c9ded0')
  rect(106, top - 14, 15, 2, '#c9ded0')
  rect(51, top - 5, 42, 5, '#263852')
  rect(55, top, 34, 2, '#263852')
  rect(53, top - 4, 38, 2, '#e5b16e')
  rect(61, top - 11, 21, 7, '#53414a')
  rect(64, top - 10, 15, 5, '#f6be76')
  rect(66, top - 9, 8, 4, phase === 'rest' ? '#fff0ab' : '#476b7c')
  rect(72, top - 17, 1, 6, '#54495a')
  rect(73, top - 17, 6, 3, '#c66e56')
  if (active) {
    for (let trail = 0; trail < 6; trail++) rect(69 + trail * 3, top + 2 + trail * 2, 3, 2, '#64acb6')
    diver(rect, 88, top + 14)
  } else {
    rect(85, top - 9, 2, 5, '#dba361')
  }
  fish(rect, 20, 47, '#87c4bf')
  fish(rect, 110, 61, '#d5a274')
}

function farm(rect: Draw, phase: Phase) {
  const night = phase === 'rest'
  rect(0, 0, 144, 84, night ? '#566a51' : '#87af59')
  rect(0, 0, 144, 17, night ? '#667e5c' : '#a4c578')
  for (let fleck = 0; fleck < 50; fleck++) {
    rect((fleck * 31 + fleck * fleck) % 143, 5 + (fleck * 17) % 77, 2, 1, '#64844b')
  }
  for (const [left, top] of [[3, 6], [15, 0], [117, 2], [129, 11], [4, 65]]) {
    rect(left + 5, top + 10, 3, 8, '#73513d')
    rect(left, top + 4, 14, 8, '#466142')
    rect(left + 2, top + 1, 10, 13, '#608649')
    rect(left + 4, top + 1, 6, 5, '#87a45d')
    rect(left + 4, top + 8, 2, 2, '#c8734c')
  }
  rect(80, 18, 64, 3, '#bd9560')
  for (let post = 83; post < 144; post += 10) rect(post, 15, 3, 9, '#ddb777')
  rect(49, 49, 12, 17, '#baa26c')
  rect(55, 63, 59, 7, '#baa26c')
  rect(24, 31, 39, 21, '#805640')
  rect(26, 33, 35, 17, '#d29962')
  for (const top of [36, 40, 44, 48]) rect(27, top, 32, 1, '#be7d56')
  rect(27, 19, 35, 2, '#6e3c42')
  rect(23, 21, 42, 3, '#b05f4c')
  rect(20, 24, 47, 3, '#d08455')
  rect(16, 27, 55, 5, '#a05749')
  rect(53, 15, 6, 8, '#96645a')
  rect(31, 37, 12, 9, '#8b553e')
  rect(33, 39, 8, 5, night ? '#ffdc83' : '#639288')
  rect(36, 38, 1, 7, '#a36d50')
  rect(50, 36, 9, 14, '#88583d')
  rect(52, 38, 5, 12, '#c58d57')
  rect(76, 34, 52, 25, '#795844')
  rect(79, 36, 46, 21, '#a16d44')
  for (let row = 0; row < 3; row++) {
    rect(80, 40 + row * 6, 44, 2, '#88573e')
    for (let crop = 0; crop < 7; crop++) {
      const left = 81 + crop * 6
      const top = 37 + row * 6
      rect(left, top + 1, 4, 2, '#507746')
      rect(left + 1, top, 2, 3, '#72954d')
      if ((crop + row) % 3 === 0) rect(left + 1, top + 2, 2, 2, '#e8a453')
    }
  }
  rect(76, 58, 52, 3, '#80a997')
  if (phase === 'active') {
    rect(69, 46, 6, 3, '#a7734d')
    rect(71, 49, 3, 3, '#e6af79')
    rect(69, 52, 6, 6, '#456775')
    rect(75, 53, 4, 3, '#a6c3b0')
    rect(81, 55, 2, 1, '#e0e7ce')
  } else {
    rect(62, 49, 4, 3, '#a6c3b0')
  }
}

function building(rect: Draw, phase: Phase, inn: boolean) {
  const active = phase === 'active'
  rect(0, 0, 144, 84, active ? '#83a9a8' : '#625b89')
  rect(0, 24, 144, 31, active ? '#aebca5' : '#cc968e')
  if (inn) {
    for (const peak of [20, 48, 116]) {
      for (let layer = 0; layer < 14; layer++) {
        rect(peak - layer * 2, 12 + layer * 3, 4 + layer * 4, 3, layer < 3 ? '#aeb1b4' : '#4d6077')
      }
    }
  } else {
    rect(10, 34, 11, 6, '#f5cd92')
    rect(8, 36, 15, 2, '#f5cd92')
  }
  rect(0, 51, 144, 33, inn ? '#34434e' : '#345f75')
  rect(0, 61, 144, 23, inn ? '#313e46' : '#28576d')
  const left = inn ? 51 : 36
  const wall = inn ? '#77717a' : '#c98568'
  const roof = inn ? '#4f4565' : '#b35f52'
  rect(left - 9, 61, 79, 5, '#413644')
  rect(left, 32, 56, 30, wall)
  for (const top of [36, 42, 48, 54]) rect(left, top, 56, 1, inn ? '#555360' : '#a16357')
  for (let slope = 0; slope < 6; slope++) rect(left + 12 - slope * 3, 17 + slope * 3, 32 + slope * 6, 3, roof)
  rect(left - 5, 33, 66, 3, inn ? '#a98b66' : '#733e4c')
  rect(left + 21, 42, 16, 20, '#423849')
  rect(left + 24, 43, 10, 19, active ? '#564754' : '#e4ab62')
  for (const offset of [7, 42]) {
    rect(left + offset, 41, 9, 10, '#4d4053')
    rect(left + offset + 2, 43, 5, 6, active ? '#63818d' : '#ffd781')
  }
  if (inn) {
    rect(39, 33, 2, 33, '#b89161')
    rect(35, 35, 10, 15, '#5572a2')
    rect(36, 50, 8, 2, '#5572a2')
    rect(38, 39, 2, 8, '#dcbc81')
    rect(36, 42, 6, 2, '#dcbc81')
    rect(77, 66, 13, 3, '#858078')
    rect(67, 73, 18, 3, '#6e6c70')
    rect(active ? 23 : 81, active ? 58 : 60, 3, 6, active ? '#809dc4' : '#9ccfc9')
  } else {
    rect(24, 59, 89, 3, '#ca9475')
    for (const piling of [30, 52, 83, 103]) rect(piling, 62, 4, 15, '#5c4352')
    for (let stripe = 0; stripe < 10; stripe++) rect(left + stripe * 5, 37, 5, 4, stripe % 2 ? '#f4cb9d' : '#b65f52')
    rect(109, active ? 51 : 63, 22, 2, '#efb67b')
    rect(112, active ? 53 : 65, 16, 3, '#94505a')
    for (const [wave, top] of [[5, 55], [106, 74], [15, 72], [121, 49]]) rect(wave, top, 14, 1, '#75a1b0')
  }
}

const painters: Record<SkinId, (rect: Draw, phase: Phase) => void> = {
  boat: (rect, phase) => sea(rect, phase, false),
  sonar: (rect, phase) => sea(rect, phase, true),
  cafe: (rect, phase) => building(rect, phase, false),
  farm,
  inn: (rect, phase) => building(rect, phase, true),
  dota: ancientRiver,
  wukong: mountainTemple,
  space: orbitalJourney,
  sunset: sunsetBeach,
  osaka: osakaNight,
}

export function paint(canvas: HTMLCanvasElement, skin: SkinId, phase: Phase) {
  const rect = pixels(canvas)
  if (rect) painters[skin](rect, phase)
}
