import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  formatCalendarDate,
  formatOrderDate,
  formatClock,
} from '../app/i18n/dates'

afterEach(() => vi.unstubAllEnvs())
describe('date semantics', () => {
  it('localizes calendar dates and UTC order instants without browser-zone drift', () => {
    for (const zone of ['America/Los_Angeles', 'Pacific/Kiritimati']) {
      vi.stubEnv('TZ', zone)
      expect(formatCalendarDate('2024-02-29', 'en')).toBe('29 Feb 2024')
      expect(formatOrderDate('2024-02-29T00:00:00.000Z', 'en')).toBe(
        '29 Feb 2024',
      )
      expect(formatCalendarDate('2024-02-29', 'ru')).toMatch(/29.*2024/)
      expect(formatCalendarDate('2024-02-29', 'uk')).not.toBe(
        formatCalendarDate('2024-02-29', 'ru'),
      )
    }
  })
  it('uses browser-local time with hour cycle 00–23', () => {
    vi.stubEnv('TZ', 'America/Los_Angeles')
    expect(formatClock(new Date('2026-01-01T08:00:00Z'), 'en').time).toBe(
      '00:00:00',
    )
    vi.stubEnv('TZ', 'Asia/Tokyo')
    expect(formatClock(new Date('2026-01-01T08:00:00Z'), 'en').time).toBe(
      '17:00:00',
    )
  })
})
