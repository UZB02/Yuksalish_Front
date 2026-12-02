import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import uzLatn from '@/locales/uz-Latn.json'
import InstallBanner from '@/components/InstallBanner.vue'
import { initInstall, resetInstall } from '@/lib/install'
import InstallView from './InstallView.vue'

const UA = {
  android:
    'Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
  androidTg:
    'Mozilla/5.0 (Linux; Android 14; SM-S911B; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0.0.0 Mobile Safari/537.36',
  iosSafari:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  iosChrome:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/126.0.0.0 Mobile/15E148 Safari/604.1',
  desktop:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
}

function mountWith(comp: object) {
  const i18n = createI18n({
    legacy: false,
    locale: 'uz-Latn',
    messages: { 'uz-Latn': uzLatn } as Record<string, typeof uzLatn>,
  })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: ['/', '/install', '/login'].map((path) => ({
      path,
      component: { template: '<div />' },
    })),
  })
  return mount(comp, { global: { plugins: [i18n, router] } })
}
function fire(outcome: 'accepted' | 'dismissed') {
  const prompt = vi.fn().mockResolvedValue(undefined)
  window.dispatchEvent(
    Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt,
      userChoice: Promise.resolve({ outcome }),
    }),
  )
  return prompt
}

describe('InstallView: platformaga mos asosiy harakat', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: false })),
    )
    initInstall()
  })

  it("Android Chrome + prompt: 'O'rnatish' tugmasi chaqiradi", async () => {
    resetInstall(UA.android)
    const prompt = fire('accepted')
    const w = mountWith(InstallView)
    await w.get('[data-testid=install-btn]').trigger('click')
    await flushPromises()
    expect(prompt).toHaveBeenCalledOnce()
    // qabul qilingach "o'rnatilgan" holatiga o'tadi
    expect(w.find('[data-testid=install-done]').exists()).toBe(true)
    expect(w.find('[data-testid=install-open]').exists()).toBe(true)
  })
  it("rad etilsa tugma o'rnida xabar chiqadi va tugma yo'qoladi (hodisa bir martalik)", async () => {
    resetInstall(UA.android)
    fire('dismissed')
    const w = mountWith(InstallView)
    await w.get('[data-testid=install-btn]').trigger('click')
    await flushPromises()
    expect(w.find('[data-testid=install-btn]').exists()).toBe(false)
    expect(w.find('[data-testid=install-android]').exists()).toBe(true)
  })
  it("iOS Safari: 3 qadamli yo'riqnoma, tugma yo'q", () => {
    resetInstall(UA.iosSafari)
    const w = mountWith(InstallView)
    expect(w.find('[data-testid=install-ios]').exists()).toBe(true)
    expect(w.findAll('[data-testid=install-ios] li')).toHaveLength(3)
    expect(w.find('[data-testid=install-btn]').exists()).toBe(false)
  })
  it("iOS Chrome: Safari'da ochish + havolani nusxalash", async () => {
    resetInstall(UA.iosChrome)
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
    const w = mountWith(InstallView)
    expect(w.get('[data-testid=install-open-other]').text()).toContain('Safari')
    await w.get('[data-testid=install-copy]').trigger('click')
    await flushPromises()
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/install`)
    expect(w.text()).toContain(uzLatn.install.copied)
    vi.unstubAllGlobals()
  })
  it("Android Telegram ichki brauzeri: Chrome'da ochish; nusxalash xatosi ko'rsatiladi", async () => {
    resetInstall(UA.androidTg)
    vi.stubGlobal('navigator', {
      ...navigator,
      clipboard: { writeText: vi.fn().mockRejectedValue(new Error('no')) },
    })
    const w = mountWith(InstallView)
    expect(w.get('[data-testid=install-open-other]').text()).toContain('Chrome')
    await w.get('[data-testid=install-copy]').trigger('click')
    await flushPromises()
    expect(w.find('[role=alert]').text()).toBe(uzLatn.install.copyFail)
    vi.unstubAllGlobals()
  })
  it("kompyuter, prompt yo'q: manzil satri matni", () => {
    resetInstall(UA.desktop)
    const w = mountWith(InstallView)
    expect(w.find('[data-testid=install-desktop]').exists()).toBe(true)
  })
  it("standalone: 'Ilova o'rnatilgan' + Kirish", () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: true })),
    )
    resetInstall(UA.android)
    const w = mountWith(InstallView)
    expect(w.text()).toContain(uzLatn.install.installed)
    expect(w.get('[data-testid=install-open]').attributes('href')).toBe('/')
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: false })),
    )
  })
  it("har holatda 'Brauzerda davom etish' havolasi bor", () => {
    for (const ua of Object.values(UA)) {
      resetInstall(ua)
      expect(mountWith(InstallView).find('[data-testid=install-continue]').exists()).toBe(true)
    }
  })
})

describe('InstallBanner', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: false })),
    )
    resetInstall(UA.android)
  })
  it("/install ga olib boradi; yopilsa yo'qoladi va qayta mount qilinganda chiqmaydi", async () => {
    const w = mountWith(InstallBanner)
    expect(w.get('a').attributes('href')).toBe('/install')
    await w.get('[data-testid=install-banner-close]').trigger('click')
    expect(w.find('[data-testid=install-banner]').exists()).toBe(false)
    resetInstall(UA.android)
    expect(mountWith(InstallBanner).find('[data-testid=install-banner]').exists()).toBe(false)
  })
  it("o'rnatilgan bo'lsa chiqmaydi", () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: true })),
    )
    resetInstall(UA.android)
    expect(mountWith(InstallBanner).find('[data-testid=install-banner]').exists()).toBe(false)
  })
})
