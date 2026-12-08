import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'
import uz from '@/locales/uz.json'
import type { Role, User } from '@/api/types'
import { useAuthStore } from '@/stores/auth'
import { useSchoolContextStore } from '@/stores/school-context'
import FinanceNetworkView from './FinanceNetworkView.vue'

const network = vi.fn()
vi.mock('@/api/finance.api', () => ({
  financeApi: { network: (...a: unknown[]) => network(...a) },
}))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })
const nb = (s: string) => s.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ')

const base = {
  studentsCount: 444,
  activeContracts: 412,
  charged: 195_720_000,
  discount: 9_320_000,
  adjustment: 0,
  accrualNet: 186_400_000,
  collected: 151_200_000,
  byMethod: {},
  refunds: 0,
  netCollected: 151_200_000,
  cashShare: 61,
  collectionRate: 81,
  debt: 48_750_000,
  debtorsCount: 30,
  overdue: 31_200_000,
  advance: 6_400_000,
  advanceCount: 12,
}
const data = (alerts: unknown[] = defaultAlerts) => ({
  period: '2026-12',
  from: '2026-09',
  to: '2027-08',
  generatedAt: '2026-12-08T04:00:00Z',
  tookMs: 1200,
  schools: [
    {
      ...base,
      schoolId: 's1',
      name: 'Yuksalish 1-maktab',
      enabled: true,
      openCashDays: { count: 1, items: [{ date: '2026-12-07', cashierName: 'Rahimova Dilnoza' }] },
    },
    {
      ...base,
      schoolId: 's3',
      name: 'Yuksalish 3-filial',
      enabled: false,
      studentsCount: 268,
      openCashDays: { count: 0, items: [] },
    },
  ],
  months: ['2026-09', '2026-10', '2026-11', '2026-12', '2027-01'].map((p, i) => ({
    period: p,
    charged: 300_000_000,
    collected: i < 4 ? 280_000_000 : 0,
    bySchool: [],
  })),
  totals: {
    ...base,
    accrualNet: 329_200_000,
    discount: 14_420_000,
    netCollected: 281_100_000,
    cashShare: 56,
    collectionRate: 85,
    debt: 70_050_000,
    overdue: 41_000_000,
    advance: 9_550_000,
    advanceCount: 38,
    openCashDays: 1,
  },
  alerts,
})
const defaultAlerts = [
  {
    type: 'big_reversal',
    schoolId: 's1',
    schoolName: 'Yuksalish 2-filial',
    at: '2026-12-06T11:42:00Z',
    amount: 2_400_000,
    receiptNo: 'K-2026-000418',
    createdByName: 'Karimov Nodir',
  },
  {
    type: 'open_cash_day',
    schoolId: 's1',
    schoolName: 'Yuksalish 1-maktab',
    at: '2026-12-07T00:00:00Z',
    date: '2026-12-07',
    cashierName: 'Rahimova Dilnoza',
  },
  {
    type: 'cash_diff',
    schoolId: 's1',
    schoolName: 'Yuksalish 1-maktab',
    at: '2026-12-05T10:00:00Z',
    date: '2026-12-05',
    diff: -150_000,
    cashierName: 'Aliyev Sardor',
  },
]

let wrapper: VueWrapper | null = null
async function mountView(role: Role = 'superadmin') {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().setSession('t', {
    id: 'u1',
    role,
    schoolId: null,
    permissions: [],
  } as unknown as User)
  const empty = { template: '<div />' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/finance/network', name: 'finance-network', component: FinanceNetworkView },
      { path: '/finance/overview', name: 'finance-overview', component: empty },
      { path: '/finance/reports', name: 'finance-reports', component: empty },
    ],
  })
  await router.push('/finance/network')
  await router.isReady()
  const push = vi.spyOn(router, 'push')
  wrapper = mount(FinanceNetworkView, {
    global: { plugins: [pinia, i18n, router] },
    attachTo: document.body,
  })
  await flushPromises()
  return { w: wrapper, push }
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-08T06:00:00Z'))
  localStorage.clear()
  network.mockReset()
  network.mockResolvedValue(data())
})
afterEach(() => {
  vi.useRealTimers()
  wrapper?.unmount()
  wrapper = null
  document.body.innerHTML = ''
})

describe('Moliya: Barcha maktablar', () => {
  it('period bilan so`raydi; qatorlar, Jami va KPI chiqadi', async () => {
    const { w } = await mountView()
    expect(network).toHaveBeenCalledWith({ period: '2026-12', from: '2026-09', to: '2027-08' })
    const t = nb(w.text())
    expect(t).toContain('Yuksalish 1-maktab')
    expect(t).toContain("444 o'quvchi · 412 shartnoma")
    expect(t).toContain('Jami · 1 ta faol maktab')
    expect(nb(w.find('[data-testid="network-total"]').text())).toContain('329 200 000')
    expect(nb(w.find('[data-testid="network-kpis"]').text())).toContain('naqd 56% · naqdsiz 44%')
    expect(nb(w.find('[data-testid="network-kpis"]').text())).toContain("muddati o'tgan 41 000 000")
    expect(w.find('[data-testid="network-readonly"]').exists()).toBe(true)
  })

  it('moliyasi o`chiq maktab: belgi va "—"', async () => {
    const { w } = await mountView()
    const row = w.find('[data-testid="network-row-s3"]')
    expect(row.find('[data-testid="network-off"]').text()).toBe("Moliya o'chiq")
    expect(row.findAll('td').filter((td) => td.text() === '—')).toHaveLength(9)
  })

  it('qator bosilsa maktab tanlanadi va Umumiyga o`tadi; Enter ham ishlaydi', async () => {
    const { w, push } = await mountView()
    await w.find('[data-testid="network-row-s1"]').trigger('click')
    expect(useSchoolContextStore().schoolId).toBe('s1')
    expect(push).toHaveBeenCalledWith({ name: 'finance-overview' })
    push.mockClear()
    const btn = w.find('[data-testid="network-row-s3"] button')
    expect(btn.element.tagName).toBe('BUTTON')
    await btn.trigger('click')
    expect(useSchoolContextStore().schoolId).toBe('s3')
  })

  it('oy tanlovi va grafik ustuni period bilan qayta so`raydi', async () => {
    const { w } = await mountView()
    network.mockClear()
    await w.find('[data-testid="network-bar-2026-11"]').trigger('click')
    await flushPromises()
    expect(network).toHaveBeenCalledWith({ period: '2026-11', from: '2026-09', to: '2027-08' })
    network.mockClear()
    await w.find('select[data-testid="network-month"]').setValue('2026-10')
    await flushPromises()
    expect(network).toHaveBeenCalledWith(expect.objectContaining({ period: '2026-10' }))
  })

  it('o`quv yili o`zgarsa period o`sha yilning oxirgi oyiga o`tadi', async () => {
    const { w } = await mountView()
    network.mockClear()
    await w.find('select[data-testid="network-year"]').setValue('2025')
    await flushPromises()
    expect(network).toHaveBeenCalledWith({ period: '2026-08', from: '2025-09', to: '2026-08' })
  })

  it('ogohlantirish matnlari va bosilganda mos sahifa', async () => {
    const { w, push } = await mountView()
    const t = nb(w.find('[data-testid="network-alerts"]').text())
    expect(t).toContain('Katta storno · Yuksalish 2-filial')
    expect(t).toContain("2 400 000 so'm, K-2026-000418")
    expect(t).toContain('Kassa kuni ochiq qolgan · Yuksalish 1-maktab')
    expect(t).toContain('7-dekabr, kassir Rahimova D. · yopilmagan')
    expect(t).toContain('Kassa yopishda kamomad')
    expect(t).toContain("−150 000 so'm")
    expect(w.find('[data-testid="network-alerts-count"]').text()).toBe('3')
    expect(w.find('[data-testid="network-reconcile-ok"]').text()).toContain("sverka farqi yo'q")
    await w.findAll('[data-testid="network-alerts"] button')[1]!.trigger('click')
    expect(push).toHaveBeenCalledWith({
      name: 'finance-reports',
      query: { tab: 'daily', date: '2026-12-07' },
    })
  })

  it('reconcile_fix bo`lsa yashil quti yo`q va Umumiyga o`tadi', async () => {
    network.mockResolvedValue(
      data([
        {
          type: 'reconcile_fix',
          schoolId: 's1',
          schoolName: 'Yuksalish 1-maktab',
          at: '2026-12-07T01:00:00Z',
          studentId: 'x',
          before: 100,
          after: 200,
        },
      ]),
    )
    const { w, push } = await mountView()
    expect(w.find('[data-testid="network-reconcile-ok"]').exists()).toBe(false)
    await w.find('[data-testid="network-alerts"] button').trigger('click')
    expect(push).toHaveBeenCalledWith({ name: 'finance-overview' })
  })

  it('xato holati va qayta urinish', async () => {
    network.mockRejectedValueOnce(new Error('boom'))
    const { w } = await mountView()
    expect(nb(w.text())).toContain("Barcha maktablar moliyasini yuklab bo'lmadi")
    await w.find('[data-testid="network-retry"]').trigger('click')
    await flushPromises()
    expect(w.find('[data-testid="network-table"]').exists()).toBe(true)
  })

  it('maktab yo`q: bo`sh holat', async () => {
    network.mockResolvedValue({ ...data([]), schools: [] })
    const { w } = await mountView()
    expect(w.find('[data-testid="network-empty"]').exists()).toBe(true)
    expect(w.find('[data-testid="network-table"]').exists()).toBe(false)
  })
})
