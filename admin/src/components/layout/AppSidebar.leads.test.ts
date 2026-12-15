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
const myTasks = vi.fn()
vi.mock('@/api/leads.api', () => ({ leadsApi: { myTasks: (...a: unknown[]) => myTasks(...a) } }))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })

async function mountSidebar(role: Role, permissions: string[], selectSchool = true) {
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
  auth.setSession('t', { id: 'u1', role, schoolId: 's1', permissions } as unknown as User)
  if (role === 'superadmin' && selectSchool) useSchoolContextStore().select('s1')
  const empty = { template: '<div />' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      ...NAV_ITEMS.map((i) => ({ path: `/${i.name}`, name: i.name, component: empty })),
      { path: '/dashboard', name: 'dashboard', component: empty },
    ],
  })
  await router.push('/dashboard')
  await router.isReady()
  const w = mount(AppSidebar, { global: { plugins: [pinia, i18n, router] } })
  await flushPromises()
  return w
}

const resp = (enabled: boolean) => ({
  effective: { enabled, lostReasons: [] },
  global: {},
  override: null,
})
const link = (w: Awaited<ReturnType<typeof mountSidebar>>, label: string) =>
  w.findAll('a').find((a) => a.text().includes(label))

describe('Sidebar: "Qabul" guruhi (Lidlar)', () => {
  beforeEach(() => {
    localStorage.clear()
    getSettings.mockReset()
    myTasks.mockReset()
    myTasks.mockResolvedValue({ items: [], counts: { overdue: 0, today: 0, tomorrow: 0, week: 0 } })
  })
  afterEach(() => vi.unstubAllGlobals())

  async function openGroup(w: Awaited<ReturnType<typeof mountSidebar>>) {
    const btn = w.findAll('button').find((b) => b.text().includes(uz.nav.groups.admission))
    await btn?.trigger('click')
    await flushPromises()
  }

  it('leads.view + leads.enabled=true: guruh va ikki band ko`rinadi', async () => {
    getSettings.mockResolvedValue(resp(true))
    const w = await mountSidebar('school_admin', ['dashboard.view', 'leads.view'])
    await openGroup(w)
    expect(getSettings).toHaveBeenCalledWith('leads', undefined)
    expect(link(w, uz.nav.leads)).toBeDefined()
    expect(link(w, uz.nav.admissionEvents)).toBeDefined()
    expect(link(w, uz.nav.leadTasks)).toBeDefined()
  })

  it('leads.enabled=false: guruh yashirin', async () => {
    getSettings.mockResolvedValue(resp(false))
    const w = await mountSidebar('school_admin', ['dashboard.view', 'leads.view'])
    expect(w.findAll('button').some((b) => b.text().includes(uz.nav.groups.admission))).toBe(false)
    expect(link(w, uz.nav.leads)).toBeUndefined()
    expect(link(w, uz.nav.admissionEvents)).toBeUndefined()
  })

  it('leads.view yo`q: yashirin va sozlama so`ralmaydi', async () => {
    getSettings.mockResolvedValue(resp(true))
    const w = await mountSidebar('school_admin', ['dashboard.view'])
    expect(link(w, uz.nav.leads)).toBeUndefined()
    expect(getSettings).not.toHaveBeenCalledWith('leads', expect.anything())
    expect(getSettings.mock.calls.some((c) => c[0] === 'leads')).toBe(false)
  })

  it('"Qabul hisoboti": faqat leads.reports bilan; "barcha maktablar" faqat superadmin uchun', async () => {
    getSettings.mockResolvedValue(resp(true))
    let w = await mountSidebar('school_admin', ['dashboard.view', 'leads.view', 'leads.reports'])
    await openGroup(w)
    expect(link(w, uz.nav.leadReport)).toBeDefined()
    expect(link(w, uz.nav.leadNetwork)).toBeUndefined()
    w = await mountSidebar('school_admin', ['dashboard.view', 'leads.view'])
    await openGroup(w)
    expect(link(w, uz.nav.leadReport)).toBeUndefined()
    w = await mountSidebar('superadmin', ['dashboard.view', 'leads.view', 'leads.reports'])
    await openGroup(w)
    expect(link(w, uz.nav.leadReport)).toBeDefined()
    // maktab tanlangan: "barcha maktablar" yashirin
    expect(link(w, uz.nav.leadNetwork)).toBeUndefined()
  })

  it('superadmin maktab tanlamagan: faqat "barcha maktablar" (maktab sozlamasi so`ralmaydi)', async () => {
    getSettings.mockResolvedValue(resp(true))
    const w = await mountSidebar('superadmin', [], false)
    expect(link(w, uz.nav.leadNetwork)).toBeDefined()
    expect(link(w, uz.nav.leadReport)).toBeUndefined()
    expect(link(w, uz.nav.leads)).toBeUndefined()
  })

  it('muddati o`tgan vazifalar soni nishonda ko`rinadi', async () => {
    getSettings.mockResolvedValue(resp(true))
    myTasks.mockResolvedValue({ items: [], counts: { overdue: 3, today: 0, tomorrow: 0, week: 0 } })
    const w = await mountSidebar('school_admin', ['dashboard.view', 'leads.view'])
    await flushPromises()
    await flushPromises()
    expect(w.find('[data-testid="nav-group-lead-badge"]').text()).toBe('3')
    await openGroup(w)
    expect(w.find('[data-testid="nav-lead-badge"]').text()).toBe('3')
  })
})
