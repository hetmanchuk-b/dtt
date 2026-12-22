import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  formatCalendarDate,
  formatOrderDate,
  formatOrderDateCompact,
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
  it('preserves low warranty years instead of remapping them into the twentieth century', () => {
    expect(formatCalendarDate('0001-01-01', 'en')).toBe('01 Jan 1')
    expect(formatCalendarDate('0099-12-31', 'en')).toBe('31 Dec 99')
  })
  it('presents the same UTC day in compact and long formats for every locale', () => {
    for (const zone of ['America/Los_Angeles', 'Pacific/Kiritimati']) {
      vi.stubEnv('TZ', zone)
      for (const locale of ['ru', 'en', 'uk'] as const) {
        const instant = '2024-02-29T23:59:59.000Z'
        expect(formatOrderDateCompact(instant, locale)).toBe(
          locale === 'en' ? '29/02/2024' : '29.02.2024',
        )
        expect(formatOrderDate(instant, locale)).toMatch(/29.*2024/)
        expect(formatOrderDate(instant, locale)).not.toBe(
          formatOrderDateCompact(instant, locale),
        )
      }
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
