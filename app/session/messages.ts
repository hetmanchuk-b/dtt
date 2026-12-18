import { translate, type Locale } from '../i18n/messages'

// Compatibility for non-component callers; UI uses the request-local composable.
export function sessionMessage(key: string, locale: Locale = 'ru'): string {
  return translate(locale, key)
}
