import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import uzLatn from '@/locales/uz-Latn.json'
import { setToken } from '@/lib/http'
import { resetKids } from '@/stores/children'
import { clearSession, session } from '@/stores/session'
import LoginView from './LoginView.vue'

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const parent = { id: 'p1', fullName: 'Karimova D.', phone: '+998901234567' }

async function open(token: string, extra = '') {
  window.history.replaceState(null, '', `/login?t=${token}${extra}`)
  const router = createRouter({
    history: createMemoryHistory(),
    routes: ['/', '/login', '/activate'].map((path) => ({
      path,
      component: { template: '<div />' },
    })),
  })
  await router.push(`/login?t=${token}`)
  await router.isReady()
  const i18n = createI18n({
    legacy: false,
    locale: 'uz-Latn',
    messages: { 'uz-Latn': uzLatn } as Record<string, typeof uzLatn>,
  })
  const w = mount(LoginView, { global: { plugins: [i18n, router] }, attachTo: document.body })
  await flushPromises()
  return { w, router }
}

describe('LoginView: Telegram havolasi (?t=)', () => {
  beforeEach(() => {
    resetKids()
    clearSession()
    session.ready = true
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    setToken(null)
    document.body.innerHTML = ''
  })

  it("muvaffaqiyat: token bir marta yuboriladi, URL tozalanadi, bosh sahifaga o'tadi", async () => {
    const f = vi
      .fn()
      .mockResolvedValue(json(200, { success: true, data: { accessToken: 'A1', parent } }))
    vi.stubGlobal('fetch', f)
    const { router } = await open('tok-success-1234567890', '&x=1')
    expect(f).toHaveBeenCalledTimes(1)
    const [url, init] = f.mock.calls[0]!
    expect(String(url)).toContain('/parent-auth/token-login')
    expect(JSON.parse((init as RequestInit).body as string)).toEqual({
      token: 'tok-success-1234567890',
    })
    expect(window.location.search).toBe('?x=1')
    expect(window.location.href).not.toContain('tok-success')
    expect(router.currentRoute.value.path).toBe('/')
    expect(session.parent?.id).toBe('p1')
  })

  it('401: tushunarli xabar, kirish sahifasida qoladi, URL tozalangan', async () => {
    const f = vi
      .fn()
      .mockResolvedValue(
        json(401, { success: false, error: { code: 'UNAUTHORIZED', message: 'x' } }),
      )
    vi.stubGlobal('fetch', f)
    const { w, router } = await open('tok-bad-12345678901234')
    expect(w.get('[role="alert"]').text()).toBe(
      "Havola yaroqsiz yoki muddati o'tgan. Botda /kirish ni qayta yuboring",
    )
    expect(window.location.search).toBe('')
    expect(router.currentRoute.value.path).toBe('/login')
    expect(session.parent).toBeNull()
  })

  it('bir xil token qayta mount bo`lganda ikkinchi marta yuborilmaydi', async () => {
    const f = vi
      .fn()
      .mockResolvedValue(
        json(401, { success: false, error: { code: 'UNAUTHORIZED', message: 'x' } }),
      )
    vi.stubGlobal('fetch', f)
    await open('tok-twice-1234567890123')
    await open('tok-twice-1234567890123')
    expect(f).toHaveBeenCalledTimes(1)
  })

  it('token bo`lmasa so`rov yuborilmaydi', async () => {
    const f = vi.fn()
    vi.stubGlobal('fetch', f)
    window.history.replaceState(null, '', '/login')
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/login', component: { template: '<div />' } }],
    })
    await router.push('/login')
    const i18n = createI18n({
      legacy: false,
      locale: 'uz-Latn',
      messages: { 'uz-Latn': uzLatn } as Record<string, typeof uzLatn>,
    })
    mount(LoginView, { global: { plugins: [i18n, router] }, attachTo: document.body })
    await flushPromises()
    expect(f).not.toHaveBeenCalled()
  })
})
