import type { Phase } from '../view'
import type { Draw } from './scenes'

function disc(rect: Draw, left: number, top: number, radius: number, color: string) {
  for (let offset = -radius; offset <= radius; offset++) {
    const half = Math.floor(Math.sqrt(radius ** 2 - offset ** 2))
    rect(left - half, top + offset, half * 2 + 1, 1, color)
  }
}

function figure(rect: Draw, left: number, top: number, cloak: string, moving: boolean) {
  rect(left + 1, top, 4, 7, '#30232e')
  rect(left + 2, top + 1, 3, 3, '#f1bf91')
  rect(left, top + 4, 6, 5, cloak)
  rect(left + 1, top + 8, 2, 3, '#30232e')
  rect(left + 4, top + 8, 2, moving ? 2 : 3, '#30232e')
  if (moving) rect(left + 5, top + 9, 2, 1, '#30232e')
}

export function ancientRiver(rect: Draw, phase: Phase) {
  const active = phase === 'active'
  const home = phase === 'rest'
  rect(0, 0, 144, 84, '#29353b')
  for (let left = 0; left < 144; left += 4) {
    const bank = 65 - Math.floor(left / 4)
    rect(left, 16, 4, bank - 16, '#494442')
    rect(left, bank - 9, 4, 10, '#696559')
    rect(left, bank, 4, 16, '#28545d')
    rect(left, bank + 2, 4, 9, '#427d80')
    rect(left, bank + 12, 4, 2, '#72a59e')
    rect(left, bank + 16, 4, 84 - bank - 16, '#414e3c')
  }
  for (const [left, top] of [[11, 19], [20, 14], [40, 15], [57, 18], [117, 20], [128, 15], [103, 54], [121, 53]]) {
    const canopy = top > 45 ? '#3c6650' : '#5f4647'
    rect(left + 4, top + 7, 2, 9, '#332c32')
    rect(left + 3, top, 4, 4, canopy)
    rect(left + 1, top + 3, 8, 4, canopy)
    rect(left - 1, top + 6, 12, 4, canopy)
  }
  for (const [left, top] of [[15, 43], [27, 57], [44, 49], [67, 55], [56, 60], [90, 41], [112, 40], [92, 65]]) {
    rect(left, top, 7, 2, '#758175')
    rect(left + 1, top, 4, 1, '#99a28b')
  }
  rect(94, 42, 23, 4, '#403237')
  rect(99, 26, 12, 17, '#69575d')
  rect(106, 28, 4, 13, '#4c414b')
  rect(96, 24, 18, 5, '#43313d')
  rect(102, 22, 6, 6, '#f17d63')
  rect(104, 23, 2, 3, '#ffbc89')
  rect(29, 55, 27, 6, '#273845')
  rect(32, 53, 21, 5, '#788b89')
  rect(37, 50, 12, 6, home ? '#b8f7ce' : '#5cac9e')
  rect(38, 45, 10, 8, '#69c9ba')
  rect(41, 41, 4, 12, home ? '#edfff0' : '#a9e4cc')
  rect(36, 46, 3, 4, '#9de3cd')
  if (home) {
    rect(25, 53, 3, 1, '#b8f7ce')
    rect(51, 46, 3, 1, '#b8f7ce')
    rect(46, 39, 2, 2, '#e7ffdf')
  }
  figure(rect, active ? 76 : 58, active ? 43 : 52, '#e7bc6b', active)
  if (active) {
    rect(82, 47, 8, 1, '#eddfb5')
    rect(87, 45, 2, 5, '#eddfb5')
  }
}

export function mountainTemple(rect: Draw, phase: Phase) {
  const active = phase === 'active'
  const lantern = phase === 'rest' ? '#ffd37a' : '#a55d41'
  rect(0, 0, 144, 84, '#4b514e')
  rect(0, 18, 144, 30, '#958071')
  disc(rect, 104, 28, 10, phase === 'rest' ? '#d78c59' : '#e5a06c')
  for (const [peak, top, color] of [[17, 17, '#585c55'], [38, 24, '#65675b'], [125, 19, '#575b53']] as const) {
    for (let layer = 0; layer < 12; layer++) {
      rect(peak - layer * 3, top + layer * 3, 4 + layer * 6, 3, color)
    }
  }
  for (const [left, top, width] of [[0, 42, 144], [5, 39, 27], [86, 43, 58], [104, 38, 28], [12, 47, 56]]) {
    rect(left, top, width, 2, '#b3a393')
  }
  rect(0, 51, 144, 33, '#464a43')
  rect(0, 68, 144, 16, '#343d38')
  rect(22, 57, 59, 5, '#766960')
  rect(29, 44, 44, 14, '#875c4b')
  rect(48, 45, 11, 13, phase === 'rest' ? '#ad794e' : '#342f30')
  for (const pillar of [29, 43, 62, 70]) rect(pillar, 43, 3, 15, '#372f33')
  for (let step = 0; step < 5; step++) rect(44 - step * 4, 27 + step * 3, 13 + step * 8, 3, '#2e3134')
  rect(40, 30, 21, 1, '#826b61')
  rect(22, 41, 57, 3, '#493536')
  rect(22, 38, 4, 2, '#493536')
  rect(75, 38, 4, 2, '#493536')
  for (const left of [33, 64]) {
    rect(left + 2, 44, 1, 2, '#352b2c')
    rect(left, 46, 5, 3, lantern)
    rect(left + 1, 49, 3, 1, '#774347')
  }
  for (const [left, top, width] of [[49, 63, 30], [62, 66, 45], [84, 63, 29], [122, 63, 15]]) {
    rect(left, top, width, 2, '#8b7b6a')
  }
  const left = active ? 105 : phase === 'rest' ? 52 : 81
  const top = active ? 51 : 52
  figure(rect, left, top, '#aa5843', active)
  for (let notch = 0; notch < 6; notch++) rect(left + 3 + notch, top + 9 - notch * 2, 1, 2, '#edbd78')
}

export function orbitalJourney(rect: Draw, phase: Phase) {
  const active = phase === 'active'
  const docked = phase === 'rest'
  rect(0, 0, 144, 84, '#181b38')
  for (let left = 0; left < 144; left += 6) {
    rect(left, 62 - Math.floor(left / 6), 6, 32, '#252448')
    rect(left, 70 - Math.floor(left / 6), 6, 18, '#302750')
  }
  for (let point = 0; point < 46; point++) {
    rect((point * 37 + point * point * 3) % 142, 13 + (point * 13) % 60, point % 13 === 0 ? 2 : 1, 1, point % 3 ? '#847eaa' : '#e8d3e0')
  }
  for (let notch = 0; notch < 14; notch++) rect(76 + notch * 4, 46 - notch, 4, 2, '#9b77a3')
  disc(rect, 104, 36, 16, '#b87f9d')
  disc(rect, 101, 34, 12, '#d89da6')
  rect(93, 28, 20, 2, '#edbfbc')
  rect(92, 34, 23, 4, '#d5a0b7')
  for (let notch = 0; notch < 14; notch++) rect(76 + notch * 4, 46 - notch, 4, 1, '#f3c8b5')
  rect(17, 48, 49, 3, '#889ab6')
  for (const left of [15, 52]) {
    rect(left, 41, 16, 14, '#485b9b')
    for (const offset of [2, 7, 12]) rect(left + offset, 43, 2, 10, '#82a9c2')
    rect(left, 47, 16, 1, '#304269')
  }
  rect(32, 43, 18, 13, '#6b829b')
  rect(35, 44, 12, 4, docked ? '#ace9cc' : '#a1c2dc')
  rect(38, 49, 7, 6, '#c8d9df')
  rect(40, 37, 2, 6, '#8ebdd3')
  rect(40, 36, 4, 2, '#d3afaa')
  if (docked) rect(32, 58, 19, 1, '#99ebc8')
  const left = active ? 75 : 36
  const top = active ? 52 : docked ? 56 : 30
  rect(left, top + 2, 14, 4, '#dfdfdb')
  rect(left + 2, top, 6, 8, '#8594bd')
  rect(left + 7, top + 2, 4, 2, '#78d5d9')
  rect(left + 11, top + 3, 5, 2, '#eee7da')
  if (active) {
    rect(left - 8, top + 3, 8, 2, '#c28bd4')
    rect(left - 4, top + 3, 4, 2, '#ffd2a4')
  }
}

export function sunsetBeach(rect: Draw, phase: Phase) {
  const active = phase === 'active'
  const home = phase === 'rest'
  rect(0, 0, 144, 84, home ? '#694a70' : '#965d7b')
  rect(0, 19, 144, 28, '#cc797c')
  rect(0, 28, 144, 19, '#ec917d')
  rect(0, 38, 144, 9, '#f5ab84')
  disc(rect, 70, home ? 43 : 40, 13, home ? '#ffcc88' : '#ffe4a5')
  for (const [left, top, width] of [[4, 27, 40], [16, 30, 20], [94, 23, 36], [104, 26, 31], [59, 37, 25]]) {
    rect(left, top, width, 1, '#f6ac96')
  }
  rect(0, 46, 144, 38, '#675e87')
  rect(0, 51, 144, 17, '#797392')
  for (let wave = 0; wave < 10; wave++) {
    rect((wave * 23 + 4) % 133, 49 + wave, 8 + wave % 4, 1, '#ac8eaa')
    rect(61 - wave + wave % 3, 47 + wave, 19 + wave * 2, 1, wave % 3 ? '#dd9999' : '#ffd09f')
  }
  for (let left = 0; left < 144; left += 6) {
    const shore = 65 - Math.floor(left / 18)
    rect(left, shore - 3, 6, 2, '#c7a9b0')
    rect(left, shore - 1, 6, 2, '#efc6ac')
    rect(left, shore + 1, 6, 84 - shore - 1, '#bb8b7b')
  }
  for (let step = 0; step < 8; step++) rect(30 - step, 40 + step * 3, 3, 4, '#523b55')
  for (const [left, top, width] of [[13, 40, 17], [18, 37, 14], [22, 35, 11], [29, 34, 12], [32, 37, 14], [34, 40, 12]]) {
    rect(left, top, width, 2, '#523b55')
  }
  rect(106, 50, 2, 14, '#654a59')
  rect(98, 47, 18, 3, '#b75171')
  rect(94, 50, 26, 3, '#d16f82')
  rect(101, 47, 5, 6, '#f8d0a1')
  rect(112, 50, 4, 3, '#f8d0a1')
  rect(98, 60, 19, 3, '#74556e')
  rect(99, 61, 17, 1, home ? '#ffdcaa' : '#a992b0')
  if (home) {
    rect(101, 57, 5, 3, '#f2bd9b')
    rect(106, 58, 8, 2, '#ba5977')
    rect(119, 59, 3, 4, '#ffc781')
  } else {
    figure(rect, active ? 66 : 91, active ? 56 : 54, '#bf5d77', active)
  }
}

export function osakaNight(rect: Draw, phase: Phase) {
  const active = phase === 'active'
  const home = phase === 'rest'
  rect(0, 0, 144, 84, '#201d3c')
  rect(0, 27, 144, 33, '#3b2b52')
  rect(0, 48, 144, 36, '#2d3658')
  for (const [left, top, width, sign] of [
    [0, 25, 17, '#75cadd'], [17, 19, 17, '#f0a796'], [35, 28, 14, '#ec88bc'],
    [52, 37, 13, '#8f87c9'], [75, 33, 15, '#e9bb92'], [92, 22, 15, '#75cadd'],
    [108, 25, 17, '#ef82a4'], [127, 20, 17, '#a891d7'],
  ] as const) {
    rect(left, top, width - 1, 50 - top, '#34294c')
    rect(left + 1, top + 1, width - 3, 2, '#594362')
    rect(left + 4, top + 5, width - 8, 8, sign)
    rect(left + 6, top + 7, width - 12, 1, '#fff0cf')
    rect(left + 6, top + 10, width - 12, 1, '#fff0cf')
    for (let glint = 0; glint < 5; glint++) {
      rect(left + 1 + (glint * 5) % 11, 55 + glint * 4, 6 + (glint * 3) % 6, 1, glint % 2 ? sign : '#54547d')
    }
  }
  rect(25, 49, 88, 2, '#ccb6bb')
  rect(25, 53, 88, 3, '#6d5a79')
  for (let post = 28; post < 112; post += 8) rect(post, 49, 1, 6, '#ab96ad')
  rect(106, 45, 25, 15, '#624754')
  rect(108, 50, 21, 7, home ? '#ffca84' : '#ae707d')
  rect(111, 50, 2, 7, '#654459')
  rect(122, 50, 2, 7, '#654459')
  rect(109, 44, 20, 3, '#da7a9d')
  rect(112, 44, 14, 1, '#ffd2b3')
  disc(rect, 116, 36, 4, '#ef7897')
  rect(111, 39, 11, 2, '#ef7897')
  for (const leg of [111, 114, 118, 121]) rect(leg, 40, 1, 2, '#ef7897')
  const left = active ? 68 : home ? 121 : 96
  figure(rect, left, home ? 47 : 41, home ? '#66425a' : '#eaacc2', active)
  if (active) {
    rect(left - 2, 41, 10, 2, '#76d2d0')
    rect(left, 39, 6, 2, '#a4e5de')
  }
}
