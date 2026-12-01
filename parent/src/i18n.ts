import { createI18n } from 'vue-i18n'
import uzLatn from './locales/uz-Latn.json'
import { loadLocale, saveLocale, type Locale } from './lib/prefs'

export const i18n = createI18n({
  legacy: false,
  locale: 'uz-Latn',
  fallbackLocale: 'uz-Latn',
  messages: { 'uz-Latn': uzLatn } as Record<string, typeof uzLatn>,
  missingWarn: false,
  fallbackWarn: false,
})

const loaders: Record<Exclude<Locale, 'uz-Latn'>, () => Promise<{ default: typeof uzLatn }>> = {
  'uz-Cyrl': () => import('./locales/uz-Cyrl.json'),
  ru: () => import('./locales/ru.json'),
}

export async function setLocale(l: Locale, persist = true) {
  if (l !== 'uz-Latn' && !i18n.global.availableLocales.includes(l)) {
    const mod = await loaders[l]()
    i18n.global.setLocaleMessage(l, mod.default)
  }
  i18n.global.locale.value = l
  document.documentElement.lang = l === 'ru' ? 'ru' : l === 'uz-Cyrl' ? 'uz-Cyrl' : 'uz'
  if (persist) saveLocale(l)
}

export const initLocale = () => setLocale(loadLocale(), false)
export const tr = (key: string, named?: Record<string, unknown>) =>
  named ? i18n.global.t(key, named) : i18n.global.t(key)
