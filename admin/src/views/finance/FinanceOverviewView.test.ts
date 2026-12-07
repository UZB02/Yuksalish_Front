import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'
import uz from '@/locales/uz.json'
import type { Role, User } from '@/api/types'
import { useAuthStore } from '@/stores/auth'
import FinanceOverviewView from './FinanceOverviewView.vue'

const overview = vi.fn()
const yearsList = vi.fn()
const getSettings = vi.fn()

vi.mock('@/api/finance.api', () => ({
  financeApi: { overview: (...a: unknown[]) => overview(...a) },
}))
vi.mock('@/api/academicYears.api', () => ({
  academicYearsApi: { list: (...a: unknown[]) => yearsList(...a) },
}))
vi.mock('@/api/settings.api', () => ({
  settingsApi: { get: (...a: unknown[]) => getSettings(...a) },
}))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })
const data = (rate: number | null = 86) => ({
  academicYearId: 'y1',
  months: [
    { period: '2026-11', charged: 409_800_000, collected: 352_400_000 },
    { period: '2026-12', charged: 412_500_000, collected: 143_200_000 },
  ],
  current: { period: '2026-12', charged: 412_500_000, collected: 143_200_000 },
  totals: {
    debt: 96_850_000,
    debtorsCount: 61,
    overdue: 41_300_000,
    advance: 18_400_000,
    advanceCount: 23,
    activeContracts: 268,
    yearCharged: 1_000_000,
    yearCollected: 860_000,
    collectionRate: rate,
  },
  methods: [
    { method: 'cash', amount: 812_400_000 },
    { method: 'card_terminal', amount: 391_700_000 },
  ],
  recent: [
    {
      id: 'e1',
      createdAt: '2026-12-07T06:42:00Z',
      type: 'payment',
      method: 'cash',
      receiptNo: 'KV-000812',
      amount: -1_650_000,
      studentId: 'st1',
      studentName: 'Aliyev Jasur',
      className: '7-B',
      createdByName: 'Aliyeva Nodira',
      reversed: false,
      note: null,
    },
    {
      id: 'e2',
      createdAt: '2026-12-07T05:30:00Z',
      type: 'payment',
      method: 'cash',
      receiptNo: 'KV-000809',
      amount: -1_650_000,
      studentId: 'st2',
      studentName: 'Toshmatov Bekzod',
      className: '9-V',
      createdByName: 'Aliyeva Nodira',
      reversed: true,
      note: null,
    },
    {
      id: 'e3',
      createdAt: '2026-12-07T05:31:00Z',
      type: 'reversal',
      method: null,
      receiptNo: null,
      amount: 1_650_000,
      studentId: 'st2',
      studentName: 'Toshmatov Bekzod',
      className: '9-V',
      createdByName: 'Rahimov D.',
      reversed: false,
      note: null,
    },
  ],
})

/** formatSom qat'iy bo'shliq (NBSP) ishlatadi */
const nb = (s: string) => s.split(String.fromCharCode(160)).join(' ')

let wrapper: VueWrapper | null = null
async function mountView(permissions = ['finance.view', 'finance.cash'], rate: number | null = 86) {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().setSession('t', {
    id: 'u1',
    role: 'school_admin' as Role,
    schoolId: 's1',
    permissions,
  } as unknown as User)
  getSettings.mockResolvedValue({
    effective: { enabled: true, twoPersonThreshold: 1_000_000, cashDayClosing: true },
  })
  overview.mockResolvedValue(data(rate))
  yearsList.mockResolvedValue({
    items: [
      { id: 'y1', name: '2026-2027', isActive: true },
      { id: 'y0', name: '2025-2026', isActive: false },
    ],
    meta: {},
  })
  const empty = { template: '<div />' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/finance/overview', name: 'finance-overview', component: FinanceOverviewView },
      { path: '/finance/debtors', name: 'finance-debtors', component: empty },
      { path: '/finance/cash', name: 'finance-cash', component: empty },
      { path: '/finance/students/:id', name: 'finance-student', component: empty },
    ],
  })
  await router.push('/finance/overview')
  await router.isReady()
  wrapper = mount(FinanceOverviewView, {
    global: { plugins: [pinia, i18n, router] },
    attachTo: document.body,
  })
  await flushPromises()
  return { w: wrapper, router }
}

beforeEach(() => {
  for (const m of [overview, yearsList, getSettings]) m.mockReset()
})
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  document.body.innerHTML = ''
})

describe('Moliya: Umumiy', () => {
  it('KPI, oylar, usullar va oxirgi amallar chiqadi; qarzdorlar havolasi bor', async () => {
    const { w } = await mountView()
    expect(overview).toHaveBeenCalledWith(undefined)
    const t = nb(w.text())
    expect(t).toContain('Dekabr hisoblangan')
    expect(t).toContain('412 500 000')
    expect(t).toContain('268 ta faol shartnoma')
    expect(t).toContain('96 850 000')
    expect(t).toContain('kechikkan 41 300 000')
    expect(t).toContain('18 400 000')
    expect(t).toContain("23 o'quvchi")
    expect(t).toContain("Yil bo'yicha yig'ildi 86%")
    expect(w.findAll('[data-testid="overview-months"] li')).toHaveLength(2)
    expect(w.findAll('[data-testid="overview-methods"] li')).toHaveLength(2)
    expect(w.find('[data-testid="overview-cur-pct"]').text()).toContain('35%')
    expect(w.find('[data-testid="overview-debtors-link"]').attributes('href')).toBe(
      '/finance/debtors',
    )
  })

  it('collectionRate null bo`lsa "—"', async () => {
    const { w } = await mountView(['finance.view'], null)
    expect(w.find('[data-testid="overview-rate"]').text()).toContain('—')
    expect(w.find('[data-testid="overview-rate"]').text()).not.toContain('%')
  })

  it('amallar: to`lov "+" yashil, storno "−" qizil, storno qilingan belgisi, o`quvchi kartasiga havola', async () => {
    const { w } = await mountView()
    const rows = w.findAll('[data-testid="overview-recent"] tbody tr')
    expect(rows).toHaveLength(3)
    expect(nb(rows[0]!.text())).toContain('+1 650 000')
    expect(rows[0]!.find('td:last-child').classes()).toContain('text-success')
    expect(nb(rows[0]!.text())).toContain("To'lov · naqd · KV-000812")
    expect(rows[1]!.find('[data-testid="reversed-badge"]').exists()).toBe(true)
    expect(nb(rows[2]!.text())).toContain('−1 650 000')
    expect(rows[2]!.find('td:last-child').classes()).toContain('text-danger')
    expect(w.findAll('[data-testid="recent-link"]')[0]!.attributes('href')).toBe(
      '/finance/students/st1',
    )
  })

  it('"To`lov qabul qilish" faqat finance.cash bilan; Kassaga o`tadi', async () => {
    const { w, router } = await mountView(['finance.view', 'finance.cash'])
    await w.find('[data-testid="overview-pay"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('finance-cash')
  })
  it('finance.cash yo`q: tugma yashirin', async () => {
    const { w } = await mountView(['finance.view'])
    expect(w.find('[data-testid="overview-pay"]').exists()).toBe(false)
  })

  it('o`quv yili tanlansa academicYearId bilan qayta so`raydi', async () => {
    const { w } = await mountView()
    overview.mockClear()
    const s = w.find<HTMLSelectElement>('[data-testid="overview-year"]')
    s.element.value = 'y0'
    await s.trigger('change')
    await flushPromises()
    expect(overview).toHaveBeenCalledWith('y0')
  })
})
