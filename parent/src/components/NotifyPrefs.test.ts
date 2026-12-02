import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import uzLatn from '@/locales/uz-Latn.json'
import { setToken } from '@/lib/http'
import NotifyPrefs from './NotifyPrefs.vue'

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const kid = (linkId: string, school = 'Maktab 1', attendance = true) => ({
  linkId,
  fullName: `Bola ${linkId}`,
  className: '5-A',
  schoolName: school,
  attendance,
})
const prefs = (over: Record<string, unknown> = {}) => ({
  telegramLinked: true,
  attendance: true,
  children: [kid('l1'), kid('l2', 'Maktab 1', false)],
  ...over,
})

let fetchMock: ReturnType<typeof vi.fn>
async function open(first: unknown) {
  fetchMock.mockResolvedValueOnce(json(200, { data: first }))
  const i18n = createI18n({
    legacy: false,
    locale: 'uz-Latn',
    messages: { 'uz-Latn': uzLatn } as Record<string, typeof uzLatn>,
  })
  const w = mount(NotifyPrefs, { global: { plugins: [i18n] } })
  await flushPromises()
  return w
}
const patchCall = () => fetchMock.mock.calls.find((c) => (c[1] as RequestInit).method === 'PATCH')

describe('NotifyPrefs', () => {
  beforeEach(() => {
    setToken('tok')
    fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
  })
  afterEach(() => vi.unstubAllGlobals())

  it("telegramLinked=false: ogohlantirish va kalitlar o'chiq", async () => {
    const w = await open(prefs({ telegramLinked: false }))
    expect(w.get('[data-testid="notify-unlinked"]').text()).toContain('botda raqamingizni ulashing')
    expect(w.get('[data-testid="notify-all"]').attributes('disabled')).toBeDefined()
    expect(w.get('[data-testid="notify-child-l1"]').attributes('disabled')).toBeDefined()
  })

  it('telegramLinked=true: ogohlantirish yoq, farzandlar ismi/sinfi, bitta maktabda maktab nomi yoq', async () => {
    const w = await open(prefs())
    expect(w.find('[data-testid="notify-unlinked"]').exists()).toBe(false)
    expect(w.text()).toContain('Bola l1')
    expect(w.text()).toContain('5-A')
    expect(w.text()).not.toContain('Maktab 1')
    expect(w.get('[data-testid="notify-child-l1"]').attributes('aria-checked')).toBe('true')
    expect(w.get('[data-testid="notify-child-l2"]').attributes('aria-checked')).toBe('false')
  })

  it("ko'p maktabda maktab nomi ko'rinadi", async () => {
    const w = await open(prefs({ children: [kid('l1'), kid('l2', 'Maktab 2')] }))
    expect(w.text()).toContain('Maktab 2')
  })

  it('umumiy kalit: darhol almashadi va PATCH {attendance:false}; farzand kalitlari nofaol', async () => {
    const w = await open(prefs())
    fetchMock.mockResolvedValueOnce(json(200, { data: prefs({ attendance: false }) }))
    await w.get('[data-testid="notify-all"]').trigger('click')
    expect(JSON.parse((patchCall()![1] as RequestInit).body as string)).toEqual({
      attendance: false,
    })
    await flushPromises()
    expect(w.get('[data-testid="notify-all"]').attributes('aria-checked')).toBe('false')
    expect(w.get('[data-testid="notify-child-l1"]').attributes('disabled')).toBeDefined()
  })

  it('farzand kaliti: PATCH {children:[{linkId, attendance}]}', async () => {
    const w = await open(prefs())
    fetchMock.mockResolvedValueOnce(
      json(200, { data: prefs({ children: [kid('l1'), kid('l2', 'Maktab 1', true)] }) }),
    )
    await w.get('[data-testid="notify-child-l2"]').trigger('click')
    expect(JSON.parse((patchCall()![1] as RequestInit).body as string)).toEqual({
      children: [{ linkId: 'l2', attendance: true }],
    })
    await flushPromises()
    expect(w.get('[data-testid="notify-child-l2"]').attributes('aria-checked')).toBe('true')
  })

  it('xatoda kalit qaytadi va xato matni chiqadi', async () => {
    const w = await open(prefs())
    fetchMock.mockResolvedValueOnce(json(500, { error: { code: 'X', message: 'x' } }))
    await w.get('[data-testid="notify-all"]').trigger('click')
    await flushPromises()
    expect(w.get('[data-testid="notify-all"]').attributes('aria-checked')).toBe('true')
    expect(w.get('[data-testid="notify-error"]').text()).toBe(uzLatn.err.server)
  })

  it('yuklash xatosida qayta urinish tugmasi', async () => {
    fetchMock.mockResolvedValueOnce(json(500, { error: { code: 'X', message: 'x' } }))
    const i18n = createI18n({
      legacy: false,
      locale: 'uz-Latn',
      messages: { 'uz-Latn': uzLatn } as Record<string, typeof uzLatn>,
    })
    const w = mount(NotifyPrefs, { global: { plugins: [i18n] } })
    await flushPromises()
    expect(w.text()).toContain(uzLatn.common.retry)
  })
})
