import { computed } from 'vue'
import { translate } from '../i18n/messages'
import {
  formatCalendarDate,
  formatOrderDate,
  formatOrderDateCompact,
} from '../i18n/dates'

export function useAppI18n() {
  const { $store } = useNuxtApp()
  const locale = computed(() => $store.state.preferences.locale)
  return {
    locale,
    message: (key: string) => translate(locale.value, key),
    calendarDate: (value: string) => formatCalendarDate(value, locale.value),
    orderDate: (value: string) => formatOrderDate(value, locale.value),
    orderDateCompact: (value: string) =>
      formatOrderDateCompact(value, locale.value),
  }
}
