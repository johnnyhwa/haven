import { expect, it } from 'vitest'
import { doesProfileMatchPage, makeProfile, registrationScope } from './profile'

it('discards query and fragment tokens but retains the configured SPA route', () => {
  const profile = makeProfile(
    'https://portal.example.test/shell?login=hidden#/attendance?session=hidden',
    'https://records.example.test/records/day?token=hidden',
  )!
  expect(profile).toEqual({
    page: 'https://portal.example.test/shell#/attendance',
    endpoint: 'https://records.example.test/records/day',
  })
  expect(doesProfileMatchPage(new URL('https://portal.example.test/shell#/attendance?page=2'), profile)).toBe(true)
  expect(doesProfileMatchPage(new URL('https://portal.example.test/shell#/attendance-archive'), profile)).toBe(false)
  expect(registrationScope(profile)).toEqual({
    origins: ['https://portal.example.test/*'],
    matches: ['https://portal.example.test/shell*'],
  })
})

it('includes only a separately selected frame origin and rejects unsafe URL patterns', () => {
  const profile = makeProfile('https://portal.example.test/', 'https://records.example.test/day', 'https://frame.example.test/view')!
  expect(registrationScope(profile)).toEqual({
    origins: ['https://portal.example.test/*', 'https://frame.example.test/*'],
    matches: ['https://portal.example.test/*', 'https://frame.example.test/view*'],
  })
  for (const invalid of ['http://example.test/shell', 'https://user:pass@example.test/shell', 'https://*.example.test/*']) {
    expect(makeProfile(invalid, 'https://records.example.test/day')).toBeNull()
  }
})
