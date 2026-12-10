import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import uzLatn from '@/locales/uz-Latn.json'
import { setToken } from '@/lib/http'
import NotifyPrefs from './NotifyPrefs.vue'

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const ALL = { attendance: true, grades: true, digest: true, exams: true, finance: true }
const kid = (linkId: string, school = 'Maktab 1', over: Record<string, unknown> = {}) => ({
  linkId,
  fullName: `Bola ${linkId}`,
  className: '5-A',
  schoolName: school,
  ...ALL,
  available: { ...ALL },
  ...over,
})
const prefs = (over: Record<string, unknown> = {}) => ({
  telegramLinked: true,
  ...ALL,
  available: { ...ALL },
  children: [kid('l1'), kid('l2', 'Maktab 1', { attendance: false })],
  ...over,
})

const KINDS = ['attendance', 'grades', 'digest', 'exams', 'finance'] as const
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
    for (const k of KINDS) {
      expect(w.get(`[data-testid="notify-all-${k}"]`).attributes('disabled')).toBeDefined()
      expect(w.get(`[data-testid="notify-child-l1-${k}"]`).attributes('disabled')).toBeDefined()
    }
  })

  it("telegramLinked=true: 4 ta umumiy kalit, farzand ismi/sinfi, bitta maktabda maktab nomi yo'q", async () => {
    const w = await open(prefs())
    expect(w.find('[data-testid="notify-unlinked"]').exists()).toBe(false)
    for (const k of KINDS) expect(w.find(`[data-testid="notify-all-${k}"]`).exists()).toBe(true)
    expect(w.text()).toContain('Baho xabarlari')
    expect(w.text()).toContain('Kunlik yakun')
    expect(w.text()).toContain('Imtihon natijalari')
    expect(w.text()).toContain('Bola l1')
    expect(w.text()).toContain('5-A')
    expect(w.text()).not.toContain('Maktab 1')
    expect(w.get('[data-testid="notify-child-l1-attendance"]').attributes('aria-checked')).toBe(
      'true',
    )
    expect(w.get('[data-testid="notify-child-l2-attendance"]').attributes('aria-checked')).toBe(
      'false',
    )
  })

  it("available=false: tur umumiyda ham, farzandda ham ko'rinmaydi", async () => {
    const w = await open(
      prefs({
        available: { ...ALL, grades: false, exams: false },
        children: [kid('l1'), kid('l2', 'Maktab 1', { available: { ...ALL, digest: false } })],
      }),
    )
    expect(w.find('[data-testid="notify-all-grades"]').exists()).toBe(false)
    expect(w.find('[data-testid="notify-all-exams"]').exists()).toBe(false)
    expect(w.find('[data-testid="notify-child-l1-grades"]').exists()).toBe(false)
    expect(w.find('[data-testid="notify-child-l1-exams"]').exists()).toBe(false)
    expect(w.find('[data-testid="notify-all-digest"]').exists()).toBe(true)
    expect(w.find('[data-testid="notify-child-l1-digest"]').exists()).toBe(true)
    expect(w.find('[data-testid="notify-child-l2-digest"]').exists()).toBe(false)
    expect(w.find('[data-testid="notify-child-l2-attendance"]').exists()).toBe(true)
  })

  it("farzandda hamma tur yo'q bo'lsa farzand qatori ko'rinmaydi", async () => {
    const none = { attendance: false, grades: false, digest: false, exams: false, finance: false }
    const w = await open(prefs({ children: [kid('l1', 'Maktab 1', { available: none })] }))
    expect(w.find('[data-testid="notify-child-l1"]').exists()).toBe(false)
  })

  it("finance: available.finance=false yoki server qaytarmasa qator yo'q; izoh bor", async () => {
    const w = await open(prefs())
    expect(w.get('[data-testid="notify-finance-note"]').text()).toBe(
      "To'lov qabul qilinganlik xabari o'chmaydi.",
    )
    const off = await open(prefs({ available: { ...ALL, finance: false } }))
    expect(off.find('[data-testid="notify-all-finance"]').exists()).toBe(false)
    const old = await open(prefs({ finance: undefined, available: { ...ALL, finance: undefined } }))
    expect(old.find('[data-testid="notify-all-finance"]').exists()).toBe(false)
  })

  it("ko'p maktabda maktab nomi ko'rinadi", async () => {
    const w = await open(prefs({ children: [kid('l1'), kid('l2', 'Maktab 2')] }))
    expect(w.text()).toContain('Maktab 2')
  })

  it.each(KINDS)(
    'umumiy %s: darhol almashadi, PATCH faqat shu maydon, farzand kaliti nofaol',
    async (k) => {
      const w = await open(prefs())
      fetchMock.mockResolvedValueOnce(json(200, { data: prefs({ [k]: false }) }))
      await w.get(`[data-testid="notify-all-${k}"]`).trigger('click')
      expect(JSON.parse((patchCall()![1] as RequestInit).body as string)).toEqual({ [k]: false })
      await flushPromises()
      expect(w.get(`[data-testid="notify-all-${k}"]`).attributes('aria-checked')).toBe('false')
      expect(w.get(`[data-testid="notify-child-l1-${k}"]`).attributes('disabled')).toBeDefined()
    },
  )

  it.each(KINDS)('farzand %s: PATCH {children:[{linkId, %s}]}', async (k) => {
    const w = await open(prefs({ children: [kid('l1'), kid('l2', 'Maktab 1', { [k]: false })] }))
    fetchMock.mockResolvedValueOnce(
      json(200, { data: prefs({ children: [kid('l1'), kid('l2')] }) }),
    )
    await w.get(`[data-testid="notify-child-l2-${k}"]`).trigger('click')
    expect(JSON.parse((patchCall()![1] as RequestInit).body as string)).toEqual({
      children: [{ linkId: 'l2', [k]: true }],
    })
    await flushPromises()
    expect(w.get(`[data-testid="notify-child-l2-${k}"]`).attributes('aria-checked')).toBe('true')
  })

  it.each(KINDS)(
    'xatoda %s kaliti qaytadi (umumiy va farzand) va xato matni chiqadi',
    async (k) => {
      const w = await open(prefs())
      fetchMock.mockResolvedValueOnce(json(500, { error: { code: 'X', message: 'x' } }))
      await w.get(`[data-testid="notify-all-${k}"]`).trigger('click')
      await flushPromises()
      expect(w.get(`[data-testid="notify-all-${k}"]`).attributes('aria-checked')).toBe('true')
      expect(w.get('[data-testid="notify-error"]').text()).toBe(uzLatn.err.server)
      fetchMock.mockResolvedValueOnce(json(500, { error: { code: 'X', message: 'x' } }))
      await w.get(`[data-testid="notify-child-l1-${k}"]`).trigger('click')
      await flushPromises()
      expect(w.get(`[data-testid="notify-child-l1-${k}"]`).attributes('aria-checked')).toBe('true')
    },
  )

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

  describe("E'lonlar kaliti", () => {
    const withAnn = (over: Record<string, unknown> = {}) =>
      prefs({
        announcements: true,
        available: { ...ALL, announcements: true },
        children: [
          kid('l1', 'Maktab 1', {
            announcements: true,
            available: { ...ALL, announcements: true },
          }),
        ],
        ...over,
      })

    it('server `announcements` bersa kalit chiqadi, izoh: muhimlari baribir keladi', async () => {
      const w = await open(withAnn())
      expect(w.get('[data-testid="notify-all-announcements"]').attributes('aria-checked')).toBe(
        'true',
      )
      expect(w.get('[data-testid="notify-announcements-note"]').text()).toContain('Muhim')
      expect(w.find('[data-testid="notify-child-l1-announcements"]').exists()).toBe(true)
    })

    it("o'chirish PATCH { announcements: false } yuboradi", async () => {
      const w = await open(withAnn())
      fetchMock.mockResolvedValueOnce(json(200, { data: withAnn({ announcements: false }) }))
      await w.get('[data-testid="notify-all-announcements"]').trigger('click')
      await flushPromises()
      expect(JSON.parse((patchCall()![1] as RequestInit).body as string)).toEqual({
        announcements: false,
      })
    })

    it("eski server (announcements yo'q): kalit ko'rinmaydi", async () => {
      const w = await open(prefs())
      expect(w.find('[data-testid="notify-all-announcements"]').exists()).toBe(false)
    })
  })
})
