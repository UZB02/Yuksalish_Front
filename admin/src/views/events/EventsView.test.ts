import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'
import uz from '@/locales/uz.json'
import { ApiError } from '@/api/errors'
import { __resetBodyLock } from '@/composables/useBodyLock'
import { useAuthStore } from '@/stores/auth'
import EventsView from './EventsView.vue'

const { list, create } = vi.hoisted(() => ({ list: vi.fn(), create: vi.fn() }))
vi.mock('@/api/admissionEvents.api', async (orig) => ({
  ...(await orig<typeof import('@/api/admissionEvents.api')>()),
  admissionEventsApi: {
    list: (...a: unknown[]) => list(...a),
    create: (...a: unknown[]) => create(...a),
  },
}))

const ev = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  type: 'test_day',
  title: `Tadbir ${id}`,
  startsAt: '2026-12-21T05:00:00.000Z',
  endsAt: null,
  place: '3-qavat',
  note: '',
  capacity: 40,
  slots: [],
  targetGrades: [],
  examSessionId: null,
  status: 'planned',
  registeredCount: 34,
  attendedCount: 0,
  noShowCount: 0,
  createdAt: '',
  ...over,
})

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })

async function mountView(permissions = ['leads.view', 'leads.manage']) {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().setSession('tok', {
    id: 'u',
    fullName: 'U',
    username: 'u',
    role: 'school_admin',
    schoolId: 's',
    permissions,
    isActive: true,
    lastLoginAt: null,
    createdAt: '',
  })
  const stub = { template: '<div data-testid="detail" />' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/admission-events', name: 'admission-events', component: EventsView },
      { path: '/admission-events/:id', name: 'admission-event', component: stub },
    ],
  })
  await router.push('/admission-events')
  const w = mount(
    { template: '<RouterView />' },
    { global: { plugins: [pinia, i18n, router] }, attachTo: document.body },
  )
  await flushPromises()
  return { w, router }
}

const byTid = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const setVal = (id: string, v: string) => {
  const el = byTid(id) as HTMLInputElement
  el.value = v
  el.dispatchEvent(new Event('input'))
}

beforeEach(() => {
  list.mockReset()
  create.mockReset()
  list.mockResolvedValue({
    items: [
      ev('b', { startsAt: '2026-12-28T06:00:00.000Z', type: 'open_day', capacity: null }),
      ev('a'),
      ev('c', { status: 'done', attendedCount: 20 }),
      ev('d', { status: 'cancelled' }),
    ],
  })
})
afterEach(() => {
  document.body.innerHTML = ''
  __resetBodyLock()
})

describe('EventsView', () => {
  it('Kelgusi: rejalashtirilganlar sana bo`yicha; O`tgan: yakunlangan va bekor qilinganlar', async () => {
    const { w } = await mountView()
    const cards = w.findAll('[data-testid="event-card"]')
    expect(cards.map((c) => c.find('h3').text())).toEqual(['Tadbir a', 'Tadbir b'])
    expect(cards[0]!.get('[data-testid="event-when"]').text()).toBe('21-dek, dushanba · 10:00')
    expect(cards[0]!.get('[data-testid="event-count"]').text()).toBe('34 / 40')
    expect(cards[1]!.text()).toContain("sig'im cheklanmagan")
    await w.get('[data-testid="tab-past"]').trigger('click')
    const past = w.findAll('[data-testid="event-card"]')
    expect(past).toHaveLength(2)
    expect(w.text()).toContain('Yakunlangan')
    expect(w.text()).toContain('Bekor qilingan')
    w.unmount()
  })

  it('bo`sh holat va yuklash xatosi', async () => {
    list.mockResolvedValue({ items: [] })
    const a = await mountView()
    expect(a.w.text()).toContain("Kelgusi tadbir yo'q")
    a.w.unmount()
    list.mockRejectedValue(new ApiError('INTERNAL', 'x', 500))
    const b = await mountView()
    expect(b.w.find('[role="alert"]').exists()).toBe(true)
    b.w.unmount()
  })

  it('leads.manage yo`q bo`lsa "+ Tadbir" ko`rinmaydi', async () => {
    const { w } = await mountView(['leads.view'])
    expect(w.find('[data-testid="event-new"]').exists()).toBe(false)
    w.unmount()
  })

  it("yaratish: bo'sh forma API ga bormaydi; to'ldirilsa POST va tadbir sahifasiga o'tish", async () => {
    create.mockResolvedValue(ev('new1'))
    const { w, router } = await mountView()
    await w.get('[data-testid="event-new"]').trigger('click')
    await flushPromises()
    byTid('event-save')!.click()
    await flushPromises()
    expect(create).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain("To'ldirish majburiy")

    setVal('event-title', 'Ochiq eshiklar')
    setVal('event-starts', '2026-12-28T11:00')
    setVal('event-capacity', '60')
    await flushPromises()
    byTid('event-save')!.click()
    await flushPromises()
    expect(create).toHaveBeenCalledTimes(1)
    expect(create.mock.calls[0]![0]).toMatchObject({
      type: 'open_day',
      title: 'Ochiq eshiklar',
      startsAt: '2026-12-28T06:00:00.000Z',
      capacity: 60,
      slots: [],
    })
    expect(router.currentRoute.value.name).toBe('admission-event')
    expect(router.currentRoute.value.params.id).toBe('new1')
    w.unmount()
  })
})
