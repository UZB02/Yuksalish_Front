import { ref } from 'vue'

export type Locale = 'uz-Latn' | 'uz-Cyrl' | 'ru'
export type ThemePref = 'auto' | 'light' | 'dark'
export const LOCALES: Locale[] = ['uz-Latn', 'uz-Cyrl', 'ru']

const LKEY = 'ym-parent-locale'
const TKEY = 'ym-parent-theme'

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
function write(key: string, v: string) {
  try {
    localStorage.setItem(key, v)
  } catch {
    /* saqlab bo'lmadi: jim */
  }
}

export function loadLocale(): Locale {
  const v = read(LKEY)
  return LOCALES.includes(v as Locale) ? (v as Locale) : 'uz-Latn'
}
export const saveLocale = (l: Locale) => write(LKEY, l)

export const themePref = ref<ThemePref>('auto')
export function applyTheme(pref: ThemePref = themePref.value) {
  themePref.value = pref
  const dark =
    pref === 'dark' ||
    (pref === 'auto' &&
      typeof matchMedia === 'function' &&
      matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.classList.toggle('dark', dark)
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', dark ? '#1e1b4b' : '#4f46e5')
}
export function setTheme(pref: ThemePref) {
  write(TKEY, pref)
  applyTheme(pref)
}
export function initTheme() {
  const v = read(TKEY)
  themePref.value = v === 'light' || v === 'dark' ? v : 'auto'
  applyTheme()
  if (typeof matchMedia === 'function') {
    matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
      if (themePref.value === 'auto') applyTheme()
    })
  }
}
