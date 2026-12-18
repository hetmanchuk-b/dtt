import { describe, expect, it } from 'vitest'
import { messages, translate, type Locale } from '../app/i18n/messages'

describe('i18n messages', () => {
  it('provides the same nonempty message keys in every locale', () => {
    const locales: Locale[] = ['ru', 'en', 'uk']
    const keys = Object.keys(messages.ru).sort()

    for (const locale of locales) {
      expect(Object.keys(messages[locale]).sort()).toEqual(keys)
      for (const value of Object.values(messages[locale])) {
        expect(value.trim()).not.toBe('')
      }
    }
  })

  it('uses the safe service-unavailable message for unknown keys', () => {
    for (const locale of ['ru', 'en', 'uk'] as const) {
      for (const key of [
        'UNKNOWN_BACKEND_DETAIL',
        '__proto__',
        'constructor',
      ]) {
        expect(translate(locale, key)).toBe(
          messages[locale].SERVICE_UNAVAILABLE,
        )
      }
    }
  })
})
