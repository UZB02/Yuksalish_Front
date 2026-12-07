import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'
import uz from '@/locales/uz.json'
import { NAV_ITEMS } from '@/constants/navigation'
import type { Role, User } from '@/api/types'
import { useAuthStore } from '@/stores/auth'
import { useSchoolContextStore } from '@/stores/school-context'
import AppSidebar from './AppSidebar.vue'

const getSettings = vi.fn()
vi.mock('@/api/settings.api', () => ({
  settingsApi: { get: (...a: unknown[]) => getSettings(...a) },
}))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })

async function mountSidebar(
  role: Role,
  permissions: string[],
  opts: { schoolId?: string | null } = {},
) {
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: true,
    media: q,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
  }))
  const pinia = createPinia()
  setActivePinia(pinia)
  const auth = useAuthStore()
  const schoolId = opts.schoolId === undefined ? 's1' : opts.schoolId
  auth.setSession('t', { id: 'u1', role, schoolId, permissions } as unknown as User)
  if (role === 'superadmin') useSchoolContextStore().select(schoolId)
  const empty = { template: '<div />' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      ...NAV_ITEMS.map((i) => ({ path: `/${i.name}`, name: i.name, component: empty })),
      { path: '/dashboard', name: 'dashboard', component: empty },
      { path: '/finance/students/:id', name: 'finance-student', component: empty },
      { path: '/profile', name: 'profile', component: empty },
    ],
  })
  await router.push('/dashboard')
  await router.isReady()
  const w = mount(AppSidebar, { global: { plugins: [pinia, i18n, router] } })
  await flushPromises()
  return { w, router }
}

type W = Awaited<ReturnType<typeof mountSidebar>>['w']
const financeLink = (w: W) => w.findAll('a').find((a) => a.text().includes(uz.nav.financeCash))
const resp = (enabled: boolean) => ({
  effective: { enabled, twoPersonThreshold: 1_000_000, cashDayClosing: true },
  global: {},
  override: null,
})

describe('Sidebar: "Kassa" (Moliya) bandi', () => {
  beforeEach(() => {
    getSettings.mockReset()
  })
  afterEach(() => vi.unstubAllGlobals())

  it('finance.* ruxsati va finance.enabled=true: ko`rinadi', async () => {
    getSettings.mockResolvedValue(resp(true))
    const { w } = await mountSidebar('school_admin', ['dashboard.view', 'finance.cash'])
    expect(financeLink(w)).toBeDefined()
    expect(getSettings).toHaveBeenCalledWith('finance', undefined)
  })

  it('har bir finance.* ruxsatining o`zi yetarli', async () => {
    getSettings.mockResolvedValue(resp(true))
    for (const p of ['finance.view', 'finance.manage', 'finance.approve', 'finance.reports']) {
      const { w } = await mountSidebar('school_admin', ['dashboard.view', p])
      expect(financeLink(w), p).toBeDefined()
    }
  })

  it('finance.enabled=false: ruxsat bo`lsa ham ko`rinmaydi', async () => {
    getSettings.mockResolvedValue(resp(false))
    const { w } = await mountSidebar('school_admin', ['dashboard.view', 'finance.cash'])
    expect(financeLink(w)).toBeUndefined()
  })

  it('finance.* ruxsati yo`q: ko`rinmaydi va sozlama so`ralmaydi', async () => {
    getSettings.mockResolvedValue(resp(true))
    const { w } = await mountSidebar('school_admin', ['dashboard.view', 'students.view'])
    expect(financeLink(w)).toBeUndefined()
    expect(getSettings).not.toHaveBeenCalledWith('finance', expect.anything())
    const t = await mountSidebar('teacher', ['dashboard.view', 'attendance.take'])
    expect(financeLink(t.w)).toBeUndefined()
  })

  it('yuklash xatosi: modul o`chiq hisoblanadi (yashirin)', async () => {
    getSettings.mockRejectedValue(new Error('403'))
    const { w } = await mountSidebar('school_admin', ['dashboard.view', 'finance.cash'])
    expect(financeLink(w)).toBeUndefined()
  })

  it('superadmin: maktab tanlanmaguncha izohsiz ko`rinadi; o`chiq maktabda izoh bilan; yoqiqda izohsiz', async () => {
    getSettings.mockImplementation((_k: string, sid?: string) =>
      Promise.resolve(resp(sid === 'ON')),
    )
    const { w } = await mountSidebar('superadmin', [], { schoolId: null })
    expect(financeLink(w)).toBeDefined()
    expect(w.find('[data-testid="nav-finance-off"]').exists()).toBe(false)
    useSchoolContextStore().select('OFF')
    await flushPromises()
    expect(financeLink(w)).toBeDefined()
    expect(w.find('[data-testid="nav-finance-off"]').text()).toBe(uz.finance.disabled.navBadge)
    useSchoolContextStore().select('ON')
    await flushPromises()
    expect(w.find('[data-testid="nav-finance-off"]').exists()).toBe(false)
  })
})
