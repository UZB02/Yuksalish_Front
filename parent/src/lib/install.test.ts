import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DISMISS_DAYS,
  detectEnv,
  dismissBanner,
  initInstall,
  promptInstall,
  resetInstall,
  resolveKind,
  useInstall,
} from './install'

const UA = {
  androidChrome:
    'Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
  androidTelegram:
    'Mozilla/5.0 (Linux; Android 14; SM-S911B; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0.0.0 Mobile Safari/537.36 Telegram-Android/10.0',
  iosSafari:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  iosChrome:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/126.0.0.0 Mobile/15E148 Safari/604.1',
  iosTelegram:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
  iosInstagram:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 330.0',
  ipadDesktopMode:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
  desktop:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
}

function stubDisplayMode(standalone: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((q: string) => ({ matches: standalone && q.includes('standalone') })),
  )
}
const none = { installed: false, hasPrompt: false }

describe('platforma aniqlash', () => {
  it('Android Chrome: prompt bor -> prompt, yo`q -> qo`lda', () => {
    const e = detectEnv(UA.androidChrome)
    expect(e).toEqual({ os: 'android', inApp: false, iosSafari: false })
    expect(resolveKind(e, { installed: false, hasPrompt: true })).toBe('prompt')
    expect(resolveKind(e, none)).toBe('android-manual')
  })
  it('iOS Safari: qo`lda yo`riqnoma (prompt bo`lsa ham)', () => {
    const e = detectEnv(UA.iosSafari)
    expect(e.iosSafari).toBe(true)
    expect(resolveKind(e, none)).toBe('ios-safari')
    expect(resolveKind(e, { installed: false, hasPrompt: true })).toBe('ios-safari')
  })
  it("iOS dagi Chrome va Telegram/Instagram ichki brauzeri -> Safari'da oching", () => {
    for (const ua of [UA.iosChrome, UA.iosTelegram, UA.iosInstagram]) {
      const e = detectEnv(ua)
      expect(e.os).toBe('ios')
      expect(e.iosSafari).toBe(false)
      expect(resolveKind(e, none)).toBe('ios-other')
    }
  })
  it('iPadOS (Macintosh + sensor) iOS deb tanilgan', () => {
    expect(detectEnv(UA.ipadDesktopMode, 5).iosSafari).toBe(true)
    expect(detectEnv(UA.ipadDesktopMode, 0).os).toBe('desktop')
  })
  it("Android ichki brauzer (Telegram WebView) -> Chrome'da oching", () => {
    const e = detectEnv(UA.androidTelegram)
    expect(e.inApp).toBe(true)
    expect(resolveKind(e, { installed: false, hasPrompt: true })).toBe('inapp')
  })
  it('kompyuter: prompt bor -> prompt, yo`q -> manzil satri matni', () => {
    const e = detectEnv(UA.desktop)
    expect(e.os).toBe('desktop')
    expect(resolveKind(e, { installed: false, hasPrompt: true })).toBe('prompt')
    expect(resolveKind(e, none)).toBe('desktop-manual')
  })
  it("o'rnatilgan bo'lsa har doim installed", () => {
    for (const ua of Object.values(UA))
      expect(resolveKind(detectEnv(ua, 5), { installed: true, hasPrompt: true })).toBe('installed')
  })
})

describe('useInstall: holat', () => {
  beforeEach(() => {
    localStorage.clear()
    stubDisplayMode(false)
    resetInstall(UA.androidChrome)
    initInstall()
  })

  it('display-mode: standalone -> installed', () => {
    stubDisplayMode(true)
    resetInstall(UA.androidChrome)
    expect(useInstall().kind.value).toBe('installed')
    expect(useInstall().bannerVisible.value).toBe(false)
  })
  it('navigator.standalone (iOS) -> installed', () => {
    vi.stubGlobal('navigator', { ...navigator, userAgent: UA.iosSafari, standalone: true })
    resetInstall(UA.iosSafari)
    expect(useInstall().installed.value).toBe(true)
    vi.unstubAllGlobals()
  })

  it('beforeinstallprompt ushlanadi, prompt chaqiriladi, qabul qilinsa installed', async () => {
    const prompt = vi.fn().mockResolvedValue(undefined)
    const ev = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt,
      userChoice: Promise.resolve({ outcome: 'accepted' as const }),
    })
    window.dispatchEvent(ev)
    expect(ev.defaultPrevented).toBe(true)
    const s = useInstall()
    expect(s.kind.value).toBe('prompt')
    expect(await promptInstall()).toBe('accepted')
    expect(prompt).toHaveBeenCalledOnce()
    expect(s.kind.value).toBe('installed')
  })
  it('rad etilsa installed emas, hodisa qayta ishlatilmaydi', async () => {
    const ev = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: vi.fn().mockResolvedValue(undefined),
      userChoice: Promise.resolve({ outcome: 'dismissed' as const }),
    })
    window.dispatchEvent(ev)
    expect(await promptInstall()).toBe('dismissed')
    expect(useInstall().kind.value).toBe('android-manual')
    expect(await promptInstall()).toBe('unavailable')
  })
  it('appinstalled hodisasi installed qiladi', () => {
    window.dispatchEvent(new Event('appinstalled'))
    expect(useInstall().installed.value).toBe(true)
  })
})

describe('banner', () => {
  beforeEach(() => {
    localStorage.clear()
    stubDisplayMode(false)
  })
  it("telefonda ko'rinadi, kompyuterda yo'q", () => {
    resetInstall(UA.androidChrome)
    expect(useInstall().bannerVisible.value).toBe(true)
    resetInstall(UA.desktop)
    expect(useInstall().bannerVisible.value).toBe(false)
  })
  it("yopilgach 14 kun ko'rinmaydi, keyin qaytadi, qayta yuklashda ham yopiq", () => {
    resetInstall(UA.iosSafari)
    const t0 = Date.now()
    dismissBanner(t0)
    expect(useInstall().bannerVisible.value).toBe(false)
    resetInstall(UA.iosSafari) // localStorage dan o'qiydi
    expect(useInstall().bannerVisible.value).toBe(false)
    dismissBanner(t0 - (DISMISS_DAYS + 1) * 86_400_000)
    expect(useInstall().bannerVisible.value).toBe(true)
  })
  it('localStorage ishlamasa xato bermaydi, seans ichida yopiq', () => {
    resetInstall(UA.androidChrome)
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    expect(() => dismissBanner()).not.toThrow()
    expect(useInstall().bannerVisible.value).toBe(false)
    spy.mockRestore()
  })
})
