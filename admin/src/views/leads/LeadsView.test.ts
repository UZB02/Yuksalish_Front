import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'
import uz from '@/locales/uz.json'
import { __resetBodyLock } from '@/composables/useBodyLock'
import LeadsKanban from '@/components/leads/LeadsKanban.vue'
import { useAuthStore } from '@/stores/auth'
import LeadsView from './LeadsView.vue'

const api = {
  board: vi.fn(),
  list: vi.fn(),
  myTasks: vi.fn(),
  changeStage: vi.fn(),
  convertPreview: vi.fn(),
}
vi.mock('@/api/leads.api', async (orig) => ({
  ...(await orig<typeof import('@/api/leads.api')>()),
  leadsApi: new Proxy(
    {},
    {
      get:
        (_t, k: string) =>
        (...a: unknown[]) =>
          (api as unknown as Record<string, (...x: unknown[]) => unknown>)[k]!(...a),
    },
  ),
}))
const evList = vi.hoisted(() => vi.fn())
vi.mock('@/api/admissionEvents.api', async (orig) => ({
  ...(await orig<typeof import('@/api/admissionEvents.api')>()),
  admissionEventsApi: { list: (...a: unknown[]) => evList(...a) },
}))
vi.mock('@/api/settings.api', () => ({
  settingsApi: {
    get: vi.fn().mockResolvedValue({ effective: { enabled: true, lostReasons: [] } }),
  },
}))

const card = (id: string, stage: string) => ({
  id,
  childFullName: `Bola ${id}`,
  stage,
  phone: '+998 90 *** ** 67',
  source: 'call',
  targetGrade: 4,
  nextActionAt: null,
  owner: null,
  tasks: { open: 1, total: 1 },
  documents: { received: 1, total: 5 },
  waitlisted: id === 'w',
})
const board = () => ({
  stages: ['new', 'contacted', 'visit', 'assessment', 'offer', 'won', 'lost'].map((s) => ({
    stage: s,
    count: s === 'new' ? 2 : 0,
    hasMore: false,
    cards: s === 'new' ? [card('a', 'new'), card('w', 'new')] : [],
  })),
  lostReasons: [],
  total: 2,
})

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })

async function mountView(permissions: string[]) {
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
  const stub = { template: '<div />' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/leads', name: 'leads', component: LeadsView },
      { path: '/leads/:id', name: 'lead-profile', component: stub },
      { path: '/leads/tasks', name: 'lead-tasks', component: stub },
      { path: '/admission-events', name: 'admission-events', component: stub },
      { path: '/admission-events/:id', name: 'admission-event', component: stub },
    ],
  })
  await router.push('/leads')
  const w = mount(
    { template: '<RouterView />' },
    { global: { plugins: [pinia, i18n, router] }, attachTo: document.body },
  )
  await flushPromises()
  return w
}

beforeEach(() => {
  Object.values(api).forEach((f) => f.mockReset())
  evList.mockReset()
  evList.mockResolvedValue({ items: [] })
  api.board.mockResolvedValue(board())
  api.list.mockResolvedValue({ items: [], meta: { page: 1, limit: 20, total: 0, totalPages: 1 } })
  api.myTasks.mockResolvedValue({
    items: [],
    counts: { overdue: 0, today: 0, tomorrow: 0, week: 0 },
  })
})
afterEach(() => {
  document.body.innerHTML = ''
  __resetBodyLock()
})

describe('LeadsView: "Qabul qilindi" ustuni va kartalar', () => {
  it('kartani "Qabul qilindi" ga tashlash (leads.convert) ustani ochadi, bosqich o`zgarmaydi', async () => {
    api.convertPreview.mockResolvedValue(new Promise(() => {}))
    const w = await mountView(['leads.view', 'leads.manage', 'leads.convert'])
    w.findComponent(LeadsKanban).vm.$emit('drop', 'a', 'new', 'won')
    await flushPromises()
    expect(api.convertPreview).toHaveBeenCalledWith('a')
    expect(api.changeStage).not.toHaveBeenCalled()
    w.unmount()
  })

  it('leads.convert yo`q: usta ochilmaydi, bosqich ham o`zgarmaydi', async () => {
    const w = await mountView(['leads.view', 'leads.manage'])
    w.findComponent(LeadsKanban).vm.$emit('drop', 'a', 'new', 'won')
    await flushPromises()
    expect(api.convertPreview).not.toHaveBeenCalled()
    expect(api.changeStage).not.toHaveBeenCalled()
    w.unmount()
  })

  it("kartada kutish ro'yxati belgisi ko'rinadi", async () => {
    const w = await mountView(['leads.view', 'leads.manage'])
    expect(w.findAll('[data-testid="card-waitlist"]')).toHaveLength(1)
    w.unmount()
  })
})

describe('LeadsView: "Yaqin tadbirlar" qatori', () => {
  const upcoming = (id: string, startsAt: string, over: Record<string, unknown> = {}) => ({
    id,
    type: 'open_day',
    title: `Tadbir ${id}`,
    startsAt,
    endsAt: null,
    capacity: 50,
    slots: [],
    registeredCount: 7,
    status: 'planned',
    ...over,
  })

  it('kelgusi 7 kun: rejalashtirilgan tadbirlar so`raladi, eng ko`pi 3 ta chip va "Hammasi" havolasi', async () => {
    const day = (n: number) => new Date(Date.now() + n * 86_400_000 + 3_600_000).toISOString()
    evList.mockResolvedValue({
      items: [
        upcoming('d', day(5)),
        upcoming('a', day(1)),
        upcoming('b', day(2)),
        upcoming('c', day(3)),
        upcoming('old', new Date(Date.now() - 86_400_000).toISOString()),
      ],
    })
    const w = await mountView(['leads.view', 'leads.manage'])
    const q = evList.mock.calls[0]![0] as { status: string; from: string; to: string }
    expect(q.status).toBe('planned')
    expect(q.from < q.to).toBe(true)
    const chips = w.findAll('[data-testid="upcoming-chip"]')
    expect(chips.map((c) => c.text())).toEqual([
      expect.stringContaining('Tadbir a'),
      expect.stringContaining('Tadbir b'),
      expect.stringContaining('Tadbir c'),
    ])
    expect(chips[0]!.text()).toContain('7 / 50')
    expect(chips[0]!.attributes('href')).toBe('/admission-events/a')
    expect(w.get('[data-testid="upcoming-all"]').attributes('href')).toBe('/admission-events')
    w.unmount()
  })

  it('tadbir yo`q yoki so`rov xato: qator jim bo`sh holatda, sahifa ishlaydi', async () => {
    const a = await mountView(['leads.view'])
    expect(a.get('[data-testid="upcoming-empty"]').text()).toContain('tadbir yo')
    a.unmount()
    evList.mockRejectedValue(new Error('x'))
    const b = await mountView(['leads.view'])
    expect(b.find('[data-testid="upcoming-empty"]').exists()).toBe(true)
    expect(b.find('[data-testid="today-row"]').exists()).toBe(true)
    b.unmount()
  })
})
