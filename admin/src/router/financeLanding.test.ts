import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { Role, User } from '@/api/types'
import { useAuthStore } from '@/stores/auth'
import { NAV_ITEMS } from '@/constants/navigation'
import router from './index'
import { useSchoolContextStore } from '@/stores/school-context'
import {
  accessContext,
  canAccess,
  financeLanding,
  firstAllowedRouteName,
  installGuards,
} from './guards'

const getSettings = vi.fn()
vi.mock('@/api/settings.api', () => ({
  settingsApi: { get: (...a: unknown[]) => getSettings(...a) },
}))

function login(role: Role, permissions: string[]) {
  const auth = useAuthStore()
  auth.setSession('t', { id: 'u1', role, schoolId: 's1', permissions } as unknown as User)
  auth.initialized = true
  return auth
}

beforeEach(() => {
  setActivePinia(createPinia())
  getSettings.mockReset()
  getSettings.mockResolvedValue({
    effective: { enabled: true, twoPersonThreshold: 1_000_000, cashDayClosing: true },
  })
})

describe('/finance yo`naltirish qoidasi', () => {
  it('finance.view -> Umumiy; aks holda Kassa', () => {
    expect(financeLanding((p) => p === 'finance.view')).toBe('finance-overview')
    expect(financeLanding((p) => p === 'finance.cash')).toBe('finance-cash')
    expect(financeLanding((p) => p === 'finance.approve')).toBe('finance-cash')
  })

  it('faqat finance.reports -> Hisobotlar; reports + cash -> Kassa', () => {
    expect(financeLanding((p) => p === 'finance.reports')).toBe('finance-reports')
    expect(financeLanding((p) => ['finance.reports', 'finance.cash'].includes(p ?? ''))).toBe(
      'finance-cash',
    )
    expect(financeLanding((p) => ['finance.reports', 'finance.view'].includes(p ?? ''))).toBe(
      'finance-overview',
    )
  })

  it('Hisobotlar marshruti finance.reports talab qiladi va menyuda bor', () => {
    const m = router.getRoutes().find((r) => r.name === 'finance-reports')!.meta
    expect(m.permission).toBe('finance.reports')
    expect(m.financeModule).toBe(true)
    expect(NAV_ITEMS.filter((i) => i.group === 'finance').map((i) => i.name)).toContain(
      'finance-reports',
    )
  })

  it('marshrut beforeEnter funksiyasi joriy foydalanuvchi ruxsatiga qaraydi', () => {
    const rec = router.getRoutes().find((r) => r.path === '/finance')!
    const fn = rec.beforeEnter as () => { name: string }
    login('school_admin', ['finance.view'])
    expect(fn()).toEqual({ name: 'finance-overview' })
    setActivePinia(createPinia())
    login('school_admin', ['finance.cash'])
    expect(fn()).toEqual({ name: 'finance-cash' })
    setActivePinia(createPinia())
    login('school_admin', ['finance.reports'])
    expect(fn()).toEqual({ name: 'finance-reports' })
  })

  it('superadmin maktabsiz /finance -> Barcha maktablar; maktab tanlansa eski qoida', () => {
    const rec = router.getRoutes().find((r) => r.path === '/finance')!
    const fn = rec.beforeEnter as () => { name: string }
    login('superadmin', [])
    expect(fn()).toEqual({ name: 'finance-network' })
    useSchoolContextStore().select('s1')
    expect(fn()).toEqual({ name: 'finance-overview' })
    useSchoolContextStore().select(null)
  })

  it('finance-network faqat superadmin: school_admin kira olmaydi va menyuda ko`rmaydi', () => {
    const m = router.getRoutes().find((r) => r.name === 'finance-network')!.meta
    expect(m.roles).toEqual(['superadmin'])
    const item = NAV_ITEMS.find((i) => i.name === 'finance-network')!
    expect(NAV_ITEMS.filter((i) => i.group === 'finance')[0]).toBe(item)
    const school = login('school_admin', ['finance.view', 'finance.cash', 'finance.reports'])
    expect(canAccess(accessContext(), m)).toBe(false)
    expect(canAccess(accessContext(), item)).toBe(false)
    expect(school.isSuperadmin).toBe(false)
    setActivePinia(createPinia())
    login('superadmin', [])
    expect(canAccess(accessContext(), m)).toBe(true)
    expect(canAccess(accessContext(), item)).toBe(true)
  })

  it('Umumiy va Qarzdorlar marshrutlari finance.view talab qiladi; menyuda Umumiy birinchi', () => {
    for (const n of ['finance-overview', 'finance-debtors']) {
      const m = router.getRoutes().find((r) => r.name === n)!.meta
      expect(m.permission).toBe('finance.view')
      expect(m.financeModule).toBe(true)
    }
    const names = NAV_ITEMS.filter((i) => i.group === 'finance').map((i) => i.name)
    expect(names.filter((n) => n !== 'finance-network')[0]).toBe('finance-overview')
    expect(names).toContain('finance-debtors')
  })
})

describe('Bosh sahifa: faqat moliya ruxsatli admin', () => {
  it('moliya sozlamasi yuklanmaganda firstAllowedRouteName null (xato sababi)', () => {
    login('school_admin', ['finance.view', 'finance.cash'])
    expect(firstAllowedRouteName(accessContext())).toBeNull()
  })

  it('guard "/" da sozlamani yuklaydi va Umumiyga yuboradi (forbidden emas)', async () => {
    login('school_admin', ['finance.view', 'finance.cash'])
    const r = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', name: 'home', component: { template: '<div />' } },
        ...['finance-overview', 'finance-cash', 'forbidden'].map((name) => ({
          path: `/${name}`,
          name,
          component: { template: '<div />' },
          meta: ['forbidden'].includes(name)
            ? {}
            : {
                permission: name === 'finance-overview' ? 'finance.view' : undefined,
                financeModule: true,
              },
        })),
      ],
    })
    installGuards(r)
    await r.push('/')
    expect(r.currentRoute.value.name).toBe('finance-overview')
  })

  it('faqat finance.cash: Kassaga tushadi', async () => {
    login('school_admin', ['finance.cash'])
    const r = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', name: 'home', component: { template: '<div />' } },
        {
          path: '/c',
          name: 'finance-cash',
          component: { template: '<div />' },
          meta: { financeModule: true },
        },
        { path: '/f', name: 'forbidden', component: { template: '<div />' } },
      ],
    })
    installGuards(r)
    await r.push('/')
    expect(r.currentRoute.value.name).toBe('finance-cash')
  })

  it('faqat finance.reports: login`dan keyin Hisobotlarga tushadi', async () => {
    login('school_admin', ['finance.reports'])
    const r = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', name: 'home', component: { template: '<div />' } },
        {
          path: '/c',
          name: 'finance-cash',
          component: { template: '<div />' },
          meta: { financeModule: true },
        },
        {
          path: '/r',
          name: 'finance-reports',
          component: { template: '<div />' },
          meta: { financeModule: true, permission: 'finance.reports' },
        },
        { path: '/f', name: 'forbidden', component: { template: '<div />' } },
      ],
    })
    installGuards(r)
    await r.push('/')
    expect(r.currentRoute.value.name).toBe('finance-reports')
  })

  it('moliya ruxsati yo`q admin: sozlama so`rovi yuborilmaydi', async () => {
    login('school_admin', ['dashboard.view'])
    const r = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', name: 'home', component: { template: '<div />' } },
        { path: '/d', name: 'dashboard', component: { template: '<div />' } },
        { path: '/f', name: 'forbidden', component: { template: '<div />' } },
      ],
    })
    installGuards(r)
    await r.push('/')
    expect(getSettings.mock.calls.filter((c) => c[0] === 'finance')).toHaveLength(0)
    expect(r.currentRoute.value.name).toBe('dashboard')
  })
})
