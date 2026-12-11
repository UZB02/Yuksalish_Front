import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import uzLatn from '@/locales/uz-Latn.json'
import AnnouncementBell from '@/components/AnnouncementBell.vue'
import AppShell from '@/components/AppShell.vue'
import HomeAnnouncementCard from '@/components/HomeAnnouncementCard.vue'
import AnnouncementsView from '@/views/AnnouncementsView.vue'
import AnnouncementView from '@/views/AnnouncementView.vue'
import { setToken } from '@/lib/http'
import { groupOf } from '@/lib/announcements'
import type { Announcement } from '@/lib/types'
import { ann, resetAnnouncements } from '@/stores/announcements'
import { kids, resetKids } from '@/stores/children'

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const ok = (data: unknown, meta?: unknown) => json(200, { success: true, data, meta })
const notFound = () =>
  json(404, { success: false, error: { code: 'NOT_FOUND', message: 'Topilmadi' } })

const A = (over: Partial<Announcement> = {}): Announcement => ({
  id: 'a1',
  title: 'Ertaga ota-onalar majlisi',
  excerpt: 'Hurmatli ota-onalar! 11-dekabr...',
  body: 'Hurmatli ota-onalar!\n\n<b>Kun tartibi</b>',
  importance: 'normal',
  schoolName: 'Yuksalish maktabi',
  audience: { type: 'school', classNames: [], children: ['Ali Valiyev'] },
  author: 'administration',
  createdAt: new Date().toISOString(),
  expiresAt: null,
  expired: false,
  read: false,
  readAt: null,
  acknowledged: false,
  ackAt: null,
  ...over,
})
const meta = (n: number, page = 1, totalPages = 1) => ({ page, limit: 30, total: n, totalPages })

let fetchMock: ReturnType<typeof vi.fn>
const urls = () =>
  fetchMock.mock.calls.map((c) => `${(c[1] as RequestInit).method ?? 'GET'} ${c[0]}`)

function plugins(initial = '/') {
  const i18n = createI18n({
    legacy: false,
    locale: 'uz-Latn',
    messages: { 'uz-Latn': uzLatn } as Record<string, typeof uzLatn>,
  })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: ['/', '/announcements', '/announcements/:id', '/menu', '/add-child', '/profile'].map(
      (path) => ({ path, component: { template: '<div data-testid="page" />' } }),
    ),
  })
  void router.push(initial)
  return { i18n, router }
}
async function mountWith(comp: object, initial = '/', opts: object = {}) {
  const { i18n, router } = plugins(initial)
  await router.isReady()
  const w = mount(comp, { global: { plugins: [i18n, router] }, attachTo: document.body, ...opts })
  await flushPromises()
  return { w, router }
}

beforeEach(() => {
  setToken('tok')
  resetAnnouncements()
  resetKids()
  fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

describe("qo'ng'iroqcha va AppShell", () => {
  it("nishon: 0 bo'lsa yo'q, bo'lsa son va aria-label", async () => {
    const { w } = await mountWith(AnnouncementBell)
    expect(w.find('[data-testid="ann-bell-badge"]').exists()).toBe(false)
    ann.unread = 2
    await flushPromises()
    expect(w.get('[data-testid="ann-bell-badge"]').text()).toBe('2')
    expect(w.get('[data-testid="ann-bell"]').attributes('aria-label')).toContain('2')
  })

  it("bosilsa /announcements ga o'tadi", async () => {
    const { w, router } = await mountWith(AnnouncementBell)
    await w.get('[data-testid="ann-bell"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/announcements')
  })

  it('AppShell: ochilganda, sahifa almashganda va oyna fokusida soni yangilanadi', async () => {
    kids.loaded = true
    kids.children = [{ linkId: 'l1', fullName: 'Ali', className: '7-A' } as never]
    kids.currentId = 'l1'
    fetchMock.mockImplementation(async (u: string) =>
      String(u).includes('unread-count') ? ok({ count: 3 }) : ok({}),
    )
    const { w, router } = await mountWith(AppShell, '/menu')
    const count = () => urls().filter((u) => u.includes('unread-count')).length
    expect(count()).toBe(1)
    expect(ann.unread).toBe(3)
    await router.push('/add-child')
    await flushPromises()
    expect(count()).toBe(2)
    window.dispatchEvent(new Event('focus'))
    await flushPromises()
    expect(count()).toBe(3)
    w.unmount()
    window.dispatchEvent(new Event('focus'))
    await flushPromises()
    expect(count()).toBe(3)
  })

  it("so'rov xatosi bo'lsa eski son qoladi", async () => {
    ann.unread = 4
    kids.loaded = true
    kids.children = [{ linkId: 'l1' } as never]
    kids.currentId = 'l1'
    fetchMock.mockRejectedValue(new TypeError('net'))
    const { w } = await mountWith(AppShell, '/menu')
    expect(ann.unread).toBe(4)
    w.unmount()
  })
})

describe('HomeAnnouncementCard', () => {
  it("o'qilmagan e'lon yo'q bo'lsa karta chiqmaydi", async () => {
    fetchMock.mockResolvedValue(ok([], meta(0)))
    const { w } = await mountWith(HomeAnnouncementCard)
    expect(w.find('[data-testid="home-ann"]').exists()).toBe(false)
  })

  it('xatoda karta chiqmaydi (bosh sahifa buzilmaydi)', async () => {
    fetchMock.mockResolvedValue(json(500, { error: { code: 'INTERNAL', message: 'x' } }))
    const { w } = await mountWith(HomeAnnouncementCard)
    expect(w.find('[data-testid="home-ann"]').exists()).toBe(false)
  })

  it("muhim e'lon birinchi, soni va 'Ochish' havolasi", async () => {
    fetchMock.mockResolvedValue(
      ok(
        [
          A({ id: 'n1', title: 'Oddiy yangilik' }),
          A({ id: 'i1', title: 'Muhim majlis', importance: 'important' }),
        ],
        meta(2),
      ),
    )
    const { w } = await mountWith(HomeAnnouncementCard)
    expect(urls()[0]).toContain('filter=unread')
    expect(w.get('[data-testid="home-ann"]').text()).toContain('Muhim majlis')
    expect(w.text()).not.toContain('Oddiy yangilik')
    expect(w.text()).toContain('2 ta o')
    expect(w.find('[data-testid="home-ann-important"]').exists()).toBe(true)
    expect(w.get('[data-testid="home-ann-open"]').attributes('href')).toBe('/announcements/i1')
  })
})

describe('AnnouncementsView', () => {
  it("guruhlar (Bugun/Avvalroq), o'qilmagan belgisi, muddati o'tgan xira", async () => {
    const old = new Date(Date.now() - 40 * 86400_000).toISOString()
    fetchMock.mockImplementation(async (u: string) =>
      String(u).includes('unread-count')
        ? ok({ count: 1 })
        : ok(
            [
              A({ id: 'u1', title: "Yangi e'lon" }),
              A({
                id: 'e1',
                title: 'Eski forma',
                read: true,
                createdAt: old,
                expired: true,
                expiresAt: old,
              }),
            ],
            meta(2),
          ),
    )
    const { w } = await mountWith(AnnouncementsView, '/announcements')
    const text = w.text()
    expect(text).toContain('Bugun')
    expect(text).toContain('Avvalroq')
    expect(text).toContain("Maktab ma'muriyati")
    expect(text).toContain('Butun maktab')
    expect(w.get('[data-testid="ann-item-u1"]').attributes('data-unread')).toBe('true')
    const dim = w.get('[data-testid="ann-item-e1"]')
    expect(dim.attributes('data-unread')).toBe('false')
    expect(dim.classes()).toContain('opacity-70')
    expect(dim.text()).toContain('Muddati tugagan')
    expect(w.get('[data-testid="ann-filter-unread"]').text()).toContain('1')
  })

  it("filtr tugmasi serverga filter parametri bilan so'raydi", async () => {
    fetchMock.mockImplementation(async (u: string) =>
      String(u).includes('unread-count') ? ok({ count: 0 }) : ok([], meta(0)),
    )
    const { w } = await mountWith(AnnouncementsView, '/announcements')
    await w.get('[data-testid="ann-filter-important"]').trigger('click')
    await flushPromises()
    expect(urls().some((u) => u.includes('filter=important'))).toBe(true)
    expect(w.text()).toContain("Muhim e'lon yo'q")
  })

  it("sinf rahbari e'loni: muallif va sinf nomi", async () => {
    fetchMock.mockImplementation(async (u: string) =>
      String(u).includes('unread-count')
        ? ok({ count: 0 })
        : ok(
            [
              A({
                id: 'c1',
                read: true,
                author: 'homeroom',
                audience: { type: 'classes', classNames: ['7-A'], children: ['Ali'] },
              }),
            ],
            meta(1),
          ),
    )
    const { w } = await mountWith(AnnouncementsView, '/announcements')
    expect(w.get('[data-testid="ann-item-c1"]').text()).toContain('Sinf rahbari · 7-A')
  })

  it('groupOf: bugun / shu hafta / avvalroq', () => {
    const now = new Date('2026-12-10T08:00:00Z') // payshanba
    expect(groupOf('2026-12-10T05:00:00Z', now)).toBe('today')
    expect(groupOf('2026-12-08T05:00:00Z', now)).toBe('week')
    expect(groupOf('2026-12-05T05:00:00Z', now)).toBe('earlier')
  })
})

describe('AnnouncementView', () => {
  const open = async (initial = '/announcements/a1') => {
    const { i18n, router } = plugins(initial)
    router.addRoute({ path: '/x', component: { template: '<i/>' } })
    await router.isReady()
    const w = mount(AnnouncementView, {
      global: { plugins: [i18n, router] },
      attachTo: document.body,
    })
    await flushPromises()
    return w
  }

  it('ochilganda GET, keyin POST read; matn HTML emas (XSS), pre-line', async () => {
    fetchMock.mockImplementation(async (u: string) => {
      if (String(u).includes('/read'))
        return ok(A({ read: true, readAt: new Date().toISOString() }))
      if (String(u).includes('unread-count')) return ok({ count: 0 })
      return ok(A({ importance: 'important', expiresAt: '2099-12-11T18:59:59.000Z' }))
    })
    const w = await open()
    expect(urls()[0]).toBe('GET /api/v1/parent/announcements/a1')
    expect(urls()).toContain('POST /api/v1/parent/announcements/a1/read')
    const body = w.get('[data-testid="ann-body"]')
    expect(body.find('b').exists()).toBe(false)
    expect(body.text()).toContain('<b>Kun tartibi</b>')
    expect(body.classes()).toContain('whitespace-pre-line')
    expect(w.text()).toContain('Muhim')
    expect(w.get('[data-testid="ann-validity"]').text()).toContain('Amal qiladi')
  })

  it("allaqachon o'qilgan bo'lsa read chaqirilmaydi", async () => {
    fetchMock.mockImplementation(async () => ok(A({ read: true })))
    await open()
    expect(urls().some((u) => u.includes('/read'))).toBe(false)
  })

  it('"Tanishdim" -> POST ack, keyin "Tanishildi · HH:MM"', async () => {
    const ackAt = '2026-12-10T09:32:00.000Z' // 14:32 Toshkent
    fetchMock.mockImplementation(async (u: string) => {
      if (String(u).endsWith('/ack')) return ok(A({ read: true, acknowledged: true, ackAt }))
      if (String(u).endsWith('/read')) return ok(A({ read: true }))
      if (String(u).includes('unread-count')) return ok({ count: 0 })
      return ok(A())
    })
    const w = await open()
    await w.get('[data-testid="ann-ack"]').trigger('click')
    await flushPromises()
    expect(urls()).toContain('POST /api/v1/parent/announcements/a1/ack')
    expect(w.find('[data-testid="ann-ack"]').exists()).toBe(false)
    expect(w.get('[data-testid="ann-acked"]').text()).toBe('✓ Tanishildi · 14:32')
  })

  it('404 -> "topilmadi" holati (StateBox), tugmalar yo`q', async () => {
    fetchMock.mockImplementation(async () => notFound())
    const w = await open('/announcements/zzz')
    expect(w.text()).toContain("E'lon topilmadi")
    expect(w.find('[data-testid="ann-ack"]').exists()).toBe(false)
    expect(urls().some((u) => u.includes('/read'))).toBe(false)
  })

  it('tarmoq xatosi: qayta urinish tugmasi', async () => {
    fetchMock.mockRejectedValue(new TypeError('net'))
    const w = await open()
    expect(w.text()).toContain('Qayta urinish')
  })
})

describe('E`lon rasmlari (ro`yxat va tafsilot)', () => {
  const T = (n: number) => `/api/v1/parent/announcements/a1/images/i${n}?v=thumb&sig=x`
  const IMG = (n: number) => ({
    id: `i${n}`,
    w: 1200,
    h: 800,
    url: `/api/v1/parent/announcements/a1/images/i${n}?v=full&sig=x`,
    thumbUrl: T(n),
  })

  it('ro`yxat: eskiz va +N (imageCount-1); rasmsiz e`londa eskiz yo`q', async () => {
    fetchMock.mockImplementation(async (u: string) =>
      String(u).includes('unread-count')
        ? ok({ count: 0 })
        : ok(
            [
              A({ id: 'a1', imageCount: 5, thumbUrl: T(1) }),
              A({ id: 'a2', imageCount: 1, thumbUrl: T(1) }),
              A({ id: 'a3' }),
            ],
            meta(3),
          ),
    )
    const { w } = await mountWith(AnnouncementsView, '/announcements')
    expect(w.findAll('[data-testid="ann-thumb"]')).toHaveLength(2)
    expect(w.get('[data-testid="ann-item-a1"] [data-testid="ann-thumb-more"]').text()).toBe('+4')
    expect(w.find('[data-testid="ann-item-a2"] [data-testid="ann-thumb-more"]').exists()).toBe(
      false,
    )
    expect(w.get('[data-testid="ann-item-a1"] img').attributes('src')).toBe(T(1))
    expect(w.get('[data-testid="ann-item-a1"] img').attributes('loading')).toBe('lazy')
  })

  it('ro`yxat: eskiz xatosida ro`yxat bir marta jim qayta yuklanadi', async () => {
    fetchMock.mockImplementation(async (u: string) =>
      String(u).includes('unread-count')
        ? ok({ count: 0 })
        : ok([A({ id: 'a1', imageCount: 2, thumbUrl: T(1) })], meta(1)),
    )
    const { w } = await mountWith(AnnouncementsView, '/announcements')
    const lists = () => urls().filter((u) => u.includes('/parent/announcements?')).length
    expect(lists()).toBe(1)
    await w.get('[data-testid="ann-item-a1"] img').trigger('error')
    await flushPromises()
    expect(lists()).toBe(2)
    await w.get('[data-testid="ann-item-a1"] img').trigger('error')
    await flushPromises()
    expect(lists()).toBe(2)
  })

  it('tafsilot: galereya; rasm xatosida e`lon faqat bir marta qayta olinadi', async () => {
    fetchMock.mockImplementation(async (u: string) => {
      if (String(u).includes('/read')) return ok(A({ read: true }))
      if (String(u).includes('unread-count')) return ok({ count: 0 })
      return ok(A({ read: true, images: [IMG(1), IMG(2), IMG(3), IMG(4)] }))
    })
    const { i18n, router } = plugins('/announcements/a1')
    await router.isReady()
    const w = mount(AnnouncementView, {
      global: { plugins: [i18n, router] },
      attachTo: document.body,
    })
    await flushPromises()
    expect(w.findAll('[data-testid="gallery-tile"]')).toHaveLength(3)
    expect(w.get('[data-testid="gallery-more"]').text()).toBe('+1')
    const gets = () => urls().filter((u) => u === 'GET /api/v1/parent/announcements/a1').length
    expect(gets()).toBe(1)
    await w.get('[data-testid="gallery"] img').trigger('error')
    await flushPromises()
    expect(gets()).toBe(2)
    await w.get('[data-testid="gallery"] img').trigger('error')
    await flushPromises()
    expect(gets()).toBe(2)
  })

  it('tafsilot: rasmsiz e`londa galereya yo`q', async () => {
    fetchMock.mockImplementation(async () => ok(A({ read: true })))
    const { i18n, router } = plugins('/announcements/a1')
    await router.isReady()
    const w = mount(AnnouncementView, { global: { plugins: [i18n, router] } })
    await flushPromises()
    expect(w.find('[data-testid="gallery"]').exists()).toBe(false)
  })
})
