import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import uzLatn from '@/locales/uz-Latn.json'
import { setToken } from '@/lib/http'
import type { ParentEvent } from '@/lib/types'
import { applySummary, kids, resetKids } from '@/stores/children'
import EventView from '@/views/EventView.vue'
import EventsView from '@/views/EventsView.vue'
import HomeView from '@/views/HomeView.vue'
import MenuView from '@/views/MenuView.vue'

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const ok = (data: unknown) => json(200, { success: true, data })
const fail = (status: number) =>
  json(status, { success: false, error: { code: 'X', message: 'x' } })

const E = (over: Partial<ParentEvent> = {}): ParentEvent => ({
  id: 'e1',
  kind: 'meeting',
  title: 'Chorak majlisi',
  description: 'Kun tartibi\n<b>qalin</b>',
  startsAt: '2030-12-27T10:00:00+05:00',
  endsAt: '2030-12-27T11:30:00+05:00',
  place: '204-xona',
  status: 'active',
  past: false,
  rsvp: true,
  rsvpUntil: '2030-12-26T18:00:00+05:00',
  canAnswer: true,
  schoolName: 'Maktab',
  children: [{ linkId: 'l1', fullName: 'Ali', className: '7-A', answer: null }],
  ...over,
})
const two = [
  { linkId: 'l1', fullName: 'Ali', className: '7-A', answer: null },
  { linkId: 'l2', fullName: 'Vali', className: '3-B', answer: 'no' as const },
]

let fetchMock: ReturnType<typeof vi.fn>
const calls = () =>
  fetchMock.mock.calls.map((c) => ({
    url: String(c[0]),
    method: (c[1] as RequestInit).method ?? 'GET',
    body: (c[1] as RequestInit).body as string | undefined,
  }))

async function mountAt(comp: object, path = '/') {
  const i18n = createI18n({
    legacy: false,
    locale: 'uz-Latn',
    messages: { 'uz-Latn': uzLatn } as Record<string, typeof uzLatn>,
  })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: ['/', '/events', '/events/:id', '/menu'].map((p) => ({
      path: p,
      component: { template: '<div />' },
    })),
  })
  void router.push(path)
  await router.isReady()
  const w = mount(comp, { global: { plugins: [i18n, router] } })
  await flushPromises()
  return w
}

const summary = (events?: boolean) => ({
  child: { linkId: 'l1', fullName: 'Ali', className: '7-A' },
  date: '2030-12-20',
  ...(events ? { events } : {}),
})

beforeEach(() => {
  setToken('tok')
  resetKids()
  fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => vi.unstubAllGlobals())

describe('EventsView', () => {
  it("bo'limlar va holat belgilari", async () => {
    fetchMock.mockImplementation(async () =>
      ok([
        E({ id: 'w' }),
        E({ id: 'y', children: [{ ...two[0], answer: 'yes' }] }),
        E({ id: 'n', children: [two[1]] }),
        E({ id: 'c', status: 'cancelled', canAnswer: false }),
        E({ id: 'i', rsvp: false, canAnswer: false }),
        E({ id: 'old', past: true, canAnswer: false }),
      ]),
    )
    const w = await mountAt(EventsView, '/events')
    const text = (id: string) => w.get(`[data-testid="event-item-${id}"]`).text()
    expect(text('w')).toContain('Javob kutilmoqda')
    expect(text('w')).toContain('27')
    expect(text('w')).toContain('204-xona')
    expect(text('y')).toContain('Qatnashaman')
    expect(text('n')).toContain('Qatnasha olmayman')
    expect(text('c')).toContain('Bekor qilindi')
    expect(text('i')).not.toContain('Javob')
    expect(w.find('[data-testid="event-item-old"]').exists()).toBe(false)

    await w.get('[data-testid="events-tab-past"]').trigger('click')
    await flushPromises()
    expect(w.find('[data-testid="event-item-old"]').exists()).toBe(true)
    expect(w.find('[data-testid="event-item-w"]').exists()).toBe(false)
    expect(calls()).toHaveLength(2)
    expect(calls()[1].url).toMatch(/\/parent\/events\?from=.+&to=.+/)
  })

  it("bo'lim o'chiq (404): yoqilmagan xabari", async () => {
    fetchMock.mockResolvedValue(fail(404))
    const w = await mountAt(EventsView, '/events')
    expect(w.text()).toContain('yoqilmagan')
  })
})

describe('EventView', () => {
  it("har farzand uchun alohida javob so'rovi; matn HTML emas", async () => {
    fetchMock
      .mockResolvedValueOnce(ok(E({ children: two })))
      .mockResolvedValueOnce(ok(E({ children: [{ ...two[0], answer: 'yes' }, two[1]] })))
    const w = await mountAt(EventView, '/events/e1')
    expect(w.get('[data-testid="event-body"]').text()).toContain('<b>qalin</b>')
    expect(w.get('[data-testid="event-no-l2"]').attributes('aria-pressed')).toBe('true')
    await w.get('[data-testid="event-yes-l1"]').trigger('click')
    await flushPromises()
    const put = calls()[1]
    expect(put.method).toBe('PUT')
    expect(put.url).toContain('/parent/events/e1/rsvp')
    expect(JSON.parse(put.body!)).toEqual({ linkId: 'l1', answer: 'yes' })
    expect(w.get('[data-testid="event-yes-l1"]').attributes('aria-pressed')).toBe('true')
  })

  it("canAnswer false: tugmalar o'chiq va sababi", async () => {
    fetchMock.mockResolvedValue(ok(E({ canAnswer: false })))
    const w = await mountAt(EventView, '/events/e1')
    expect(w.get('[data-testid="event-yes-l1"]').attributes('disabled')).toBeDefined()
    expect(w.get('[data-testid="event-no-l1"]').attributes('disabled')).toBeDefined()
    expect(w.get('[data-testid="event-closed"]').text()).toContain('muddati tugagan')
  })

  it('409: xabar chiqadi va holat yangilanadi', async () => {
    fetchMock
      .mockResolvedValueOnce(ok(E()))
      .mockResolvedValueOnce(fail(409))
      .mockResolvedValueOnce(ok(E({ canAnswer: false, status: 'cancelled' })))
    const w = await mountAt(EventView, '/events/e1')
    await w.get('[data-testid="event-yes-l1"]').trigger('click')
    await flushPromises()
    expect(w.get('[role="alert"]').text()).toContain('yopilgan')
    expect(w.get('[data-testid="event-closed"]').text()).toContain('bekor qilingan')
  })

  it('404: topilmadi', async () => {
    fetchMock.mockResolvedValue(fail(404))
    const w = await mountAt(EventView, '/events/zz')
    expect(w.text()).toContain('Tadbir topilmadi')
  })
})

describe('menyu va bosh sahifa', () => {
  const setup = (events?: boolean) => {
    kids.children = [{ linkId: 'l1', fullName: 'Ali', className: '7-A' } as never]
    kids.currentId = 'l1'
    kids.summary = summary(events) as never
    applySummary(kids.summary!)
    fetchMock.mockImplementation(async (u: string) => {
      if (String(u).includes('/parent/events')) return ok([E()])
      if (String(u).includes('/summary')) return ok(summary(events))
      return fail(404)
    })
  }

  it("events:true bo'lsa menyuda band va bosh sahifada karta", async () => {
    setup(true)
    const menu = await mountAt(MenuView, '/menu')
    expect(menu.find('a[href="/events"]').exists()).toBe(true)
    const home = await mountAt(HomeView)
    expect(home.get('[data-testid="home-event"]').text()).toContain('Chorak majlisi')
  })

  it("kalit yo'q bo'lsa ikkalasi ham yo'q va so'rov ketmaydi", async () => {
    setup()
    const menu = await mountAt(MenuView, '/menu')
    expect(menu.find('a[href="/events"]').exists()).toBe(false)
    const home = await mountAt(HomeView)
    expect(home.find('[data-testid="home-event"]').exists()).toBe(false)
    expect(calls().some((c) => c.url.includes('/parent/events'))).toBe(false)
  })
})
