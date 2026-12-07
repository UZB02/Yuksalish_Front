import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'
import uz from '@/locales/uz.json'
import type { Role, User } from '@/api/types'
import { useAuthStore } from '@/stores/auth'
import FinanceReportsView from './FinanceReportsView.vue'

const dailyReport = vi.fn()
const monthlyReport = vi.fn()
const classesReport = vi.fn()
const discountsReport = vi.fn()
const downloadFile = vi.fn()
const getSettings = vi.fn()

vi.mock('@/api/finance.api', () => ({
  financeApi: {
    dailyReport: (...a: unknown[]) => dailyReport(...a),
    monthlyReport: (...a: unknown[]) => monthlyReport(...a),
    classesReport: (...a: unknown[]) => classesReport(...a),
    discountsReport: (...a: unknown[]) => discountsReport(...a),
  },
}))
vi.mock('@/api/download', () => ({ downloadFile: (...a: unknown[]) => downloadFile(...a) }))
vi.mock('@/api/settings.api', () => ({
  settingsApi: { get: (...a: unknown[]) => getSettings(...a) },
}))
vi.mock('@/api/academic-years.api', () => ({
  academicYearsApi: {
    list: vi.fn().mockResolvedValue({
      items: [{ id: 'y1', name: '2026-2027', isActive: true }],
    }),
  },
}))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })
const nb = (s: string) => s.split(String.fromCharCode(160)).join(' ')
const bucket = (sum = 0, count = 0) => ({ count, sum })
const totals = (o: Record<string, unknown> = {}) => ({
  payments: bucket(),
  refunds: bucket(),
  reversals: { ...bucket(), paymentsSum: 0, refundsSum: 0 },
  net: 0,
  ...o,
})

function seed() {
  dailyReport.mockResolvedValue({
    date: '2026-12-07',
    cashiers: [
      {
        cashierId: 'c1',
        cashierName: 'Karimova Nodira',
        methods: [
          { method: 'cash', ...totals({ payments: bucket(3_500_000, 2), net: 3_500_000 }) },
        ],
        total: totals({ payments: bucket(3_500_000, 2), net: 3_500_000 }),
        cashDay: null,
      },
    ],
    total: totals({ payments: bucket(3_500_000, 2), net: 3_500_000 }),
    payments: [
      {
        id: 'p1',
        type: 'payment',
        receiptNo: 'R-1',
        time: '2026-12-07T05:30:00.000Z',
        method: 'cash',
        amount: 3_500_000,
        studentId: 's1',
        studentName: 'Rahimov Sardor',
        reversed: false,
        createdBy: 'c1',
        createdByName: 'Karimova Nodira',
      },
    ],
    paymentsTruncated: false,
  })
  const m = {
    charged: 10_000_000,
    discount: 1_000_000,
    adjustment: 0,
    accrualNet: 9_000_000,
    collected: 8_000_000,
    byMethod: {
      cash: 5_000_000,
      card_terminal: 3_000_000,
      bank: 0,
      click: 0,
      payme: 0,
      transfer: 0,
    },
    refunds: 0,
    netCollected: 8_000_000,
  }
  monthlyReport.mockResolvedValue({
    from: '2026-09',
    to: '2027-05',
    months: [{ period: '2026-09', ...m }],
    totals: m,
  })
  const c = {
    studentsCount: 20,
    charged: 50_000_000,
    discount: 0,
    paid: 40_000_000,
    debt: 10_000_000,
    overdue: 4_000_000,
    advance: 0,
    collectionRate: 80,
  }
  classesReport.mockResolvedValue({
    academicYearId: 'y1',
    academicYearName: '2026-2027',
    startDate: '2026-09-01',
    endDate: '2027-05-31',
    classes: [
      { classId: 'k1', className: '8-A', ...c },
      { classId: null, className: 'x', ...c, collectionRate: null },
    ],
    totals: c,
  })
  discountsReport.mockResolvedValue({
    academicYearId: 'y1',
    academicYearName: '2026-2027',
    basis: 'period',
    items: [
      {
        id: 'd1',
        studentId: 's1',
        studentName: 'Rahimov Sardor',
        className: '8-A',
        contractId: 'ct1',
        contractNumber: '12',
        percent: 10,
        periods: ['2026-09', '2026-10'],
        kind: 'sibling',
        reason: null,
        status: 'active',
        approvedByName: 'Admin',
        createdAt: '2026-09-01T00:00:00.000Z',
        givenAmount: 600_000,
        shared: true,
      },
    ],
    byKind: [{ kind: 'sibling', count: 1, givenAmount: 600_000 }],
    totals: { count: 1, givenAmount: 600_000 },
  })
}

let wrapper: VueWrapper | null = null
async function mountView(url = '/finance/reports', permissions = ['finance.reports']) {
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
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/finance/reports', name: 'finance-reports', component: FinanceReportsView }],
  })
  await router.push(url)
  await router.isReady()
  wrapper = mount(FinanceReportsView, {
    global: { plugins: [pinia, i18n, router] },
    attachTo: document.body,
  })
  await flushPromises()
  return { w: wrapper, router }
}

beforeEach(() => {
  for (const m of [
    dailyReport,
    monthlyReport,
    classesReport,
    discountsReport,
    downloadFile,
    getSettings,
  ])
    m.mockReset()
  seed()
  downloadFile.mockResolvedValue('x.xlsx')
})
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  document.body.innerHTML = ''
})

describe('Moliya hisobotlari', () => {
  it('sarlavha izohi; standart tab Kunlik: bugungi sana bilan so`raydi, KPI va jadval', async () => {
    const { w } = await mountView()
    expect(w.text()).toContain('Har bir raqam jurnaldan hisoblanadi')
    expect(dailyReport).toHaveBeenCalledTimes(1)
    expect(dailyReport.mock.calls[0]![0].date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(w.findAll('[role="tab"]')).toHaveLength(4)
    expect(nb(w.find('[data-testid="kpi-payments"]').text())).toContain("3 500 000 so'm")
    expect(w.text()).toContain('Karimova Nodira')
    expect(w.text()).toContain('Rahimov Sardor')
  })

  it('?tab= bilan ochiladi va tab bosilganda URL yangilanadi', async () => {
    const { w, router } = await mountView('/finance/reports?tab=classes')
    expect(classesReport).toHaveBeenCalledWith(undefined)
    expect(dailyReport).not.toHaveBeenCalled()
    expect(w.find('[data-testid="reports-tab-classes"]').attributes('aria-selected')).toBe('true')
    await w.find('[data-testid="reports-tab-monthly"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query.tab).toBe('monthly')
    expect(monthlyReport).toHaveBeenCalledWith({ from: undefined, to: undefined })
  })

  it('Oylik: jami qatori va oy oralig`i parametrlari', async () => {
    const { w } = await mountView('/finance/reports?tab=monthly')
    const t = nb(w.text())
    expect(t).toContain('Sentabr 2026')
    expect(t).toContain('Jami')
    expect(t).toContain('9 000 000')
    const to = w.find('[data-testid="monthly-to"]')
    await to.setValue('2026-12')
    await flushPromises()
    expect(monthlyReport).toHaveBeenLastCalledWith({ from: '2026-09', to: '2026-12' })
  })

  it('Sinflar: "Sinfsiz" qatori, jami va izoh', async () => {
    const { w } = await mountView('/finance/reports?tab=classes')
    const t = nb(w.text())
    expect(t).toContain('Sinfsiz')
    expect(t).toContain('8-A')
    expect(t).toContain('80%')
    expect(t).toContain("joriy sinf bo'yicha")
  })

  it('Chegirmalar: tur filtri API ga o`tadi, shared izohi ko`rinadi', async () => {
    const { w } = await mountView('/finance/reports?tab=discounts')
    expect(discountsReport).toHaveBeenCalledWith({
      academicYearId: undefined,
      kind: undefined,
      status: undefined,
    })
    expect(w.find('[data-testid="shared-note"]').exists()).toBe(true)
    expect(w.find('[data-testid="discounts-bykind"]').text()).toContain('Aka-uka')
    const sel = document.body.querySelector<HTMLSelectElement>('[data-testid="discounts-kind"]')!
    sel.value = 'social'
    sel.dispatchEvent(new Event('change'))
    await flushPromises()
    expect(discountsReport).toHaveBeenLastCalledWith({
      academicYearId: 'y1',
      kind: 'social',
      status: undefined,
    })
  })

  it('Excel: har tab o`z manzili va format=xlsx bilan downloadFile ni chaqiradi', async () => {
    const { w } = await mountView()
    await w.find('[data-testid="report-excel"]').trigger('click')
    await flushPromises()
    expect(downloadFile.mock.calls[0]![0]).toBe('/finance/reports/daily')
    expect(downloadFile.mock.calls[0]![1].params).toMatchObject({ format: 'xlsx' })
    expect(downloadFile.mock.calls[0]![1].params.date).toMatch(/^\d{4}-\d{2}-\d{2}$/)

    await w.find('[data-testid="reports-tab-monthly"]').trigger('click')
    await flushPromises()
    await w.find('[data-testid="report-excel"]').trigger('click')
    await flushPromises()
    expect(downloadFile.mock.calls[1]![0]).toBe('/finance/reports/monthly')
    expect(downloadFile.mock.calls[1]![1].params).toEqual({
      from: '2026-09',
      to: '2027-05',
      format: 'xlsx',
    })

    await w.find('[data-testid="reports-tab-discounts"]').trigger('click')
    await flushPromises()
    await w.find('[data-testid="report-excel"]').trigger('click')
    await flushPromises()
    expect(downloadFile.mock.calls[2]![0]).toBe('/finance/reports/discounts')
    expect(downloadFile.mock.calls[2]![1].params).toMatchObject({
      academicYearId: 'y1',
      format: 'xlsx',
    })
  })

  it('Excel yuklanayotganda o`chiq; xatoda toast', async () => {
    const { useToast } = await import('@/composables/useToast')
    let reject!: (e: unknown) => void
    downloadFile.mockReturnValue(new Promise((_, r) => (reject = r)))
    const { w } = await mountView()
    const btn = w.find('[data-testid="report-excel"]')
    await btn.trigger('click')
    expect(btn.attributes('disabled')).toBeDefined()
    reject(new Error('boom'))
    await flushPromises()
    expect(btn.attributes('disabled')).toBeUndefined()
    expect(useToast().toasts.length).toBeGreaterThan(0)
  })

  it('yuklash xatosi va bo`sh holat', async () => {
    dailyReport.mockRejectedValue(new Error('x'))
    const { w } = await mountView()
    expect(w.text()).toContain("Hisobotni yuklab bo'lmadi")
    expect(w.find('[data-testid="report-excel"]').attributes('disabled')).toBeDefined()
  })

  it('tab klaviatura: o`ng strelka keyingi tabga o`tadi', async () => {
    const { w } = await mountView()
    await w.find('[role="tablist"]').trigger('keydown', { key: 'ArrowRight' })
    await flushPromises()
    expect(w.find('[data-testid="reports-tab-monthly"]').attributes('aria-selected')).toBe('true')
  })
})
