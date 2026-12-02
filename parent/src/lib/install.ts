import { computed, ref, shallowRef } from 'vue'

/** Ilovani bosh ekranga o'rnatish (PWA). Service worker yo'q: faqat manifest + `beforeinstallprompt`. */

export type Os = 'ios' | 'android' | 'desktop'
export interface Env {
  os: Os
  /** Telegram/Instagram/Facebook kabi ilova ichidagi brauzer (o'rnatib bo'lmaydi) */
  inApp: boolean
  /** iOS da haqiqiy Safari (faqat u "Bosh ekranga qo'shish" ni biladi) */
  iosSafari: boolean
}
/** `prompt` = bir bosishda; qolganlari qo'lda yo'riqnoma */
export type InstallKind =
  | 'installed'
  | 'prompt'
  | 'ios-safari'
  | 'ios-other'
  | 'inapp'
  | 'android-manual'
  | 'desktop-manual'

interface PromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const IN_APP = /Instagram|FBAN|FBAV|FB_IAB|Telegram|Line\/|Snapchat|TikTok|musical_ly|; wv\)/i
const IOS_OTHER = /CriOS|FxiOS|EdgiOS|OPiOS|GSA\/|YaBrowser|DuckDuckGo/i

/** Sof funksiya (testlanadi): UA va sensor nuqtalari soni bo'yicha muhit */
export function detectEnv(ua: string, maxTouchPoints = 0): Env {
  // iPadOS 13+ o'zini "Macintosh" deb tanishtiradi, lekin sensorli
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1)
  const os: Os = ios ? 'ios' : /Android/i.test(ua) ? 'android' : 'desktop'
  const inApp = IN_APP.test(ua)
  // WKWebView da "Safari/" bo'lmaydi; haqiqiy Safari da "Version/" va "Safari/" bor
  const iosSafari =
    os === 'ios' && /Version\//.test(ua) && /Safari\//.test(ua) && !IOS_OTHER.test(ua) && !inApp
  return { os, inApp, iosSafari }
}

/** Sof funksiya (testlanadi): qaysi yo'riqnoma/harakat ko'rsatilsin */
export function resolveKind(env: Env, s: { installed: boolean; hasPrompt: boolean }): InstallKind {
  if (s.installed) return 'installed'
  if (env.os === 'ios') return env.iosSafari ? 'ios-safari' : 'ios-other'
  if (env.inApp) return 'inapp'
  if (s.hasPrompt) return 'prompt'
  return env.os === 'android' ? 'android-manual' : 'desktop-manual'
}

export function isStandalone(): boolean {
  try {
    if (typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches)
      return true
    return (navigator as Navigator & { standalone?: boolean }).standalone === true
  } catch {
    return false
  }
}

function currentEnv(): Env {
  return detectEnv(navigator.userAgent, navigator.maxTouchPoints ?? 0)
}

const env = ref<Env>(currentEnv())
const deferred = shallowRef<PromptEvent | null>(null)
const installedFlag = ref(isStandalone())
let bound = false

/** main.ts da, router dan oldin: hodisa ilova ochilishida bir marta keladi, shuning uchun erta ushlanadi */
export function initInstall() {
  if (bound || typeof window === 'undefined') return
  bound = true
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferred.value = e as PromptEvent
  })
  window.addEventListener('appinstalled', () => {
    installedFlag.value = true
    deferred.value = null
  })
}

/** Testlar uchun: holatni qayta tiklash */
export function resetInstall(ua?: string, maxTouchPoints = 0) {
  env.value = ua === undefined ? currentEnv() : detectEnv(ua, maxTouchPoints)
  deferred.value = null
  installedFlag.value = isStandalone()
  dismissedAt.value = readDismissed()
}

export type PromptResult = 'accepted' | 'dismissed' | 'unavailable'

export async function promptInstall(): Promise<PromptResult> {
  const ev = deferred.value
  if (!ev) return 'unavailable'
  // hodisa faqat bir marta ishlatiladi
  deferred.value = null
  try {
    await ev.prompt()
    const { outcome } = await ev.userChoice
    if (outcome === 'accepted') installedFlag.value = true
    return outcome
  } catch {
    return 'unavailable'
  }
}

/** Havola nusxalash: clipboard bo'lmasa false (foydalanuvchi qo'lda nusxalaydi) */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

// ---- Kirish sahifasi bannerini yopish (14 kun) ----
const DKEY = 'ym-parent-install-dismissed'
export const DISMISS_DAYS = 14

function readDismissed(): number {
  try {
    return Number(localStorage.getItem(DKEY)) || 0
  } catch {
    return 0
  }
}
const dismissedAt = ref(readDismissed())

export function dismissBanner(now = Date.now()) {
  dismissedAt.value = now
  try {
    localStorage.setItem(DKEY, String(now))
  } catch {
    /* saqlab bo'lmadi: shu seansda yopiq turadi */
  }
}

export function useInstall() {
  const installed = computed(() => installedFlag.value)
  const kind = computed(() =>
    resolveKind(env.value, { installed: installedFlag.value, hasPrompt: !!deferred.value }),
  )
  const mobile = computed(() => env.value.os !== 'desktop')
  /** banner: faqat telefonda, o'rnatilmagan va 14 kun ichida yopilmagan bo'lsa */
  const bannerVisible = computed(
    () =>
      mobile.value &&
      !installedFlag.value &&
      Date.now() - dismissedAt.value > DISMISS_DAYS * 86_400_000,
  )
  return { env, kind, installed, mobile, bannerVisible, install: promptInstall }
}
