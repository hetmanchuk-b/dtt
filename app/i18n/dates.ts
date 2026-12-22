import type { Locale } from '../preferences/state'

const dateLocales: Record<Locale, string> = {
  ru: 'ru-RU',
  en: 'en-GB',
  uk: 'uk-UA',
}
const dateOptions: Intl.DateTimeFormatOptions = {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
}

// Rendering only: keep calendar strings in state. An explicit UTC surrogate and
// UTC formatter prevent a warranty boundary moving to yesterday west of UTC.
export function formatCalendarDate(value: string, locale: Locale): string {
  return new Intl.DateTimeFormat(dateLocales[locale], dateOptions).format(
    // ISO parsing preserves years 0001–0099; Date.UTC remaps them to 1901–1999.
    new Date(`${value}T00:00:00.000Z`),
  )
}
export function formatOrderDate(value: string, locale: Locale): string {
  return new Intl.DateTimeFormat(dateLocales[locale], dateOptions).format(
    new Date(value),
  )
}
export function formatOrderDateCompact(value: string, locale: Locale): string {
  return new Intl.DateTimeFormat(dateLocales[locale], {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(value))
}
export function formatClock(value: Date, locale: Locale) {
  return {
    date: new Intl.DateTimeFormat(dateLocales[locale], {
      weekday: 'long',
      year: 'numeric',
      month: 'short',
      day: '2-digit',
    }).format(value),
    time: new Intl.DateTimeFormat(dateLocales[locale], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    }).format(value),
  }
}
