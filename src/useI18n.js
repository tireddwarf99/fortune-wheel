import { useSyncExternalStore } from 'react'
import {
  formatWinnerDate,
  getDefaultItems,
  getLocale,
  setLocale,
  subscribeLocale,
  translate,
} from './i18n.js'

const TRANSLATORS = {
  en: (key, params) => translate('en', key, params),
  uk: (key, params) => translate('uk', key, params),
}

const FORMATTERS = {
  en: (date) => formatWinnerDate(date, 'en'),
  uk: (date) => formatWinnerDate(date, 'uk'),
}

export default function useI18n() {
  const locale = useSyncExternalStore(subscribeLocale, getLocale)
  return {
    locale,
    setLocale,
    t: TRANSLATORS[locale] ?? TRANSLATORS.en,
    defaultItems: getDefaultItems(locale),
    formatDate: FORMATTERS[locale] ?? FORMATTERS.en,
  }
}
