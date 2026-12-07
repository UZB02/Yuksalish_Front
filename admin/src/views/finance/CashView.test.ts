import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'
import uz from '@/locales/uz.json'
import { ApiError } from '@/api/errors'
import type { CashResult, DailyReport, FinanceStudentHit } from '@/api/finance.api'
import type { Role, User } from '@/api/types'
import { useAuthStore } from '@/stores/auth'
import { useSchoolContextStore } from '@/stores/school-context'
import CashView from './CashView.vue'

const search = vi.fn()
const createPayment = vi.fn()
const dailyReport = vi.fn()
const reverseEntry = vi.fn()
const getSettings = vi.fn()

vi.mock('@/api/finance.api', () => ({
  financeApi: {
    search: (...a: unknown[]) => search(...a),
    createPayment: (...a: unknown[]) => createPayment(...a),
    dailyReport: (...a: unknown[]) => dailyReport(...a),
    reverseEntry: (...a: unknown[]) => reverseEntry(...a),
    closeCashDay: vi.fn(),
    balance: vi.fn(),
    contracts: vi.fn(),
    receiptPdf: vi.fn(),
  },
}))
vi.mock('@/api/students.api', () => ({ studentsApi: { get: vi.fn() } }))
vi.mock('@/api/settings.api', () => ({
  settingsApi: { get: (...a: unknown[]) => getSettings(...a) },
}))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })

const HITS: FinanceStudentHit[] = [
  {
    studentId: 'st1',
    fullName: 'Karimov Jasur',
    className: '5-A',
    balance: 3_500_000,
    activeContract: { id: 'c1', number: '2026-0142', monthlyAmount: 3_500_000, discountPercent: 0 },
  },
  {
    studentId: 'st2',
    fullName: 'Karimova Madina',
    className: '2-B',
    balance: -500_000,
    activeContract: null,
  },
]

const totals = (net: number) => ({
  payments: { count: 1, sum: net },
  reversals: { count: 0, sum: 0, paymentsSum: 0, refundsSum: 0 },
  refunds: { count: 0, sum: 0 },
  net,
})
const NOW = new Date().toISOString()
function report(over: Partial<DailyReport> = {}): DailyReport {
  return {
    date: '2026-12-07',
    cashiers: [
      {
        cashierId: 'u1',
        cashierName: 'Aliyeva Nodira',
        methods: [{ method: 'cash', ...totals(3_000_000) }],
        total: totals(3_000_000),
        cashDay: {
          id: 'cd1',
          status: 'open',
          expectedCash: 3_000_000,
          expectedCashAtClose: null,
          countedCash: null,
          diff: null,
        },
      },
    ],
    total: totals(3_000_000),
    payments: [
      {
        id: 'p1',
        type: 'payment',
        receiptNo: '2026-000318',
        time: NOW,
        method: 'cash',
        amount: 3_000_000,
        studentId: 'st9',
        studentName: 'Rahimova Laylo',
        reversed: false,
        createdBy: 'u1',
        createdByName: 'Aliyeva Nodira',
      },
      {
        id: 'p2',
        type: 'payment',
        receiptNo: '2026-000311',
        time: NOW,
        method: 'cash',
        amount: 6_000_000,
        studentId: 'st8',
        studentName: 'Sobirova Dilnoza',
        reversed: false,
        createdBy: 'u2',
        createdByName: 'Boshqa Kassir',
      },
      {
        id: 'p3',
        type: 'payment',
        receiptNo: '2026-000315',
        time: NOW,
        method: 'cash',
        amount: 3_000_000,
        studentId: 'st7',
        studentName: 'Olimov Bekzod',
        reversed: true,
        createdBy: 'u1',
        createdByName: 'Aliyeva Nodira',
      },
    ],
    paymentsTruncated: false,
    ...over,
  }
}

const okPayment = (over: Partial<CashResult> = {}) =>
  ({
    id: 'e1',
    studentId: 'st1',
    type: 'payment',
    amount: -3_500_000,
    method: 'cash',
    receiptNo: '2026-000319',
    balance: 0,
    ...over,
  }) as CashResult

let wrapper: VueWrapper | null = null

async function mountCash(
  opts: { role?: Role; permissions?: string[]; schoolId?: string | null; enabled?: boolean } = {},
) {
  const { role = 'school_admin', permissions = ['finance.cash'], enabled = true } = opts
  const pinia = createPinia()
  setActivePinia(pinia)
  const auth = useAuthStore()
  const schoolId = opts.schoolId === undefined ? 's1' : opts.schoolId
  auth.setSession('t', { id: 'u1', role, schoolId, permissions } as unknown as User)
  if (role === 'superadmin') useSchoolContextStore().select(schoolId)
  getSettings.mockResolvedValue({
    effective: { enabled, twoPersonThreshold: 1_000_000, cashDayClosing: true },
  })
  const empty = { template: '<div />' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/finance/cash', name: 'finance-cash', component: empty },
      { path: '/finance/students/:id', name: 'finance-student', component: empty },
    ],
  })
  await router.push('/finance/cash')
  await router.isReady()
  wrapper = mount(CashView, {
    global: { plugins: [pinia, i18n, router] },
    attachTo: document.body,
  })
  await flushPromises()
  return wrapper
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const btn = (testid: string) =>
  document.body.querySelector<HTMLButtonElement>(`[data-testid="${testid}"]`)

async function searchAndPick(w: VueWrapper, q = 'Karimov') {
  const input = w.find('[data-testid="student-search"]')
  await input.setValue(q)
  await wait(300)
  await flushPromises()
  return w.findAll('[data-testid="student-option"]')
}
async function setAmount(w: VueWrapper, digits: string) {
  const el = w.find('[data-testid="money-input"]').element as HTMLInputElement
  el.value = digits
  await w.find('[data-testid="money-input"]').trigger('input')
}

beforeEach(() => {
  search.mockReset().mockResolvedValue(HITS)
  createPayment.mockReset()
  dailyReport.mockReset().mockResolvedValue(report())
  reverseEntry.mockReset()
  getSettings.mockReset()
})
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  document.body.innerHTML = ''
})

describe('Kassa: qidiruv va tanlash', () => {
  it('ro`yxatda qarz qizil / avans yashil, shartnomasiz kulrang va tanlanmaydi', async () => {
    const w = await mountCash()
    const opts = await searchAndPick(w)
    expect(search).toHaveBeenCalledWith('Karimov', 10)
    expect(opts).toHaveLength(2)
    expect(opts[0]!.text()).toContain('qarz')
    expect(opts[0]!.text()).toContain('3 500 000')
    expect(opts[1]!.text()).toContain("Shartnoma yo'q")
    expect(opts[1]!.attributes('aria-disabled')).toBe('true')
    await opts[1]!.trigger('click')
    expect(w.find('[data-testid="selected-student"]').exists()).toBe(false)
    await opts[0]!.trigger('click')
    const sel = w.find('[data-testid="selected-student"]')
    expect(sel.text()).toContain('Karimov Jasur')
    expect(sel.text()).toContain('2026-0142')
    // tez chiplar
    expect(w.find('[data-testid="chip-debt"]').exists()).toBe(true)
    await w.find('[data-testid="chip-m2"]').trigger('click')
    expect((w.find('[data-testid="money-input"]').element as HTMLInputElement).value).toBe(
      '7 000 000',
    )
  })

  it('qidiruv 250ms debounce: tez yozilganda bitta so`rov', async () => {
    const w = await mountCash()
    const input = w.find('[data-testid="student-search"]')
    await input.setValue('K')
    await input.setValue('Ka')
    await input.setValue('Kar')
    await wait(100)
    expect(search).not.toHaveBeenCalled()
    await wait(300)
    expect(search).toHaveBeenCalledTimes(1)
    expect(search).toHaveBeenCalledWith('Kar', 10)
  })
})

describe('Kassa: to`lov oqimi', () => {
  async function pickAndFill(w: VueWrapper) {
    const opts = await searchAndPick(w)
    await opts[0]!.trigger('click')
    await setAmount(w, '3500000')
  }

  it('muvaffaqiyat: so`rov tanasi, yashil banner, ro`yxat yangilanadi, forma tozalanadi', async () => {
    createPayment.mockResolvedValue(okPayment())
    const w = await mountCash()
    await pickAndFill(w)
    expect(w.find('[data-testid="pay-footer"]').text()).toContain('3 500 000')
    dailyReport.mockClear()
    await w.find('[data-testid="pay-submit"]').trigger('click')
    await flushPromises()
    expect(createPayment).toHaveBeenCalledTimes(1)
    expect(createPayment.mock.calls[0]![0]).toMatchObject({
      studentId: 'st1',
      amount: 3_500_000,
      method: 'cash',
    })
    const banner = w.find('[data-testid="received-banner"]')
    expect(banner.text()).toContain('3 500 000')
    expect(banner.text()).toContain('Karimov Jasur')
    expect(banner.text()).toContain('2026-000319')
    expect(w.find('[data-testid="received-print"]').exists()).toBe(true)
    expect(dailyReport).toHaveBeenCalled()
    expect(w.find('[data-testid="selected-student"]').exists()).toBe(false)
    await w.find('[data-testid="received-close"]').trigger('click')
    expect(w.find('[data-testid="received-banner"]').exists()).toBe(false)
  })

  it('ikki marta bosish: bitta so`rov', async () => {
    let resolve!: (v: CashResult) => void
    createPayment.mockImplementation(() => new Promise<CashResult>((r) => (resolve = r)))
    const w = await mountCash()
    await pickAndFill(w)
    const el = w.find('[data-testid="pay-submit"]').element as HTMLButtonElement
    el.click()
    el.click() // DOM yangilanmasdan: tugma hali disabled emas
    await flushPromises()
    expect(createPayment).toHaveBeenCalledTimes(1)
    expect((w.find('[data-testid="pay-submit"]').element as HTMLButtonElement).disabled).toBe(true)
    resolve(okPayment())
    await flushPromises()
    expect(createPayment).toHaveBeenCalledTimes(1)
  })

  it('PROBABLE_DUPLICATE: sariq ogohlantirish, "Baribir qabul qilish" = shu kalit + confirmDuplicate', async () => {
    createPayment
      .mockRejectedValueOnce(
        new ApiError('PROBABLE_DUPLICATE', 'takror', 409, [
          { path: 'entryId', message: 'e0' },
          { path: 'receiptNo', message: '2026-000318' },
          { path: 'createdAt', message: NOW },
        ]),
      )
      .mockResolvedValueOnce(okPayment())
    const w = await mountCash()
    await pickAndFill(w)
    await w.find('[data-testid="pay-submit"]').trigger('click')
    await flushPromises()
    const warn = w.find('[data-testid="duplicate-warning"]')
    expect(warn.exists()).toBe(true)
    expect(warn.text()).toContain('Karimov Jasur')
    expect(warn.text()).toContain('2026-000318')
    // asosiy tugma bloklangan: faqat "Baribir qabul qilish"
    expect((w.find('[data-testid="pay-submit"]').element as HTMLButtonElement).disabled).toBe(true)
    await w.find('[data-testid="duplicate-confirm"]').trigger('click')
    await flushPromises()
    expect(createPayment).toHaveBeenCalledTimes(2)
    const [a, b] = createPayment.mock.calls.map((c) => c[0])
    expect(b.idempotencyKey).toBe(a.idempotencyKey)
    expect(b.confirmDuplicate).toBe(true)
    expect(a.confirmDuplicate).toBeUndefined()
    expect(w.find('[data-testid="received-banner"]').exists()).toBe(true)
  })

  it('tarmoq xatosi: "Qayta urinish" shu kalit bilan, ikkinchi to`lov yaratilmaydi', async () => {
    createPayment
      .mockRejectedValueOnce(new ApiError('NETWORK', 'timeout', 0))
      .mockResolvedValueOnce(okPayment())
    const w = await mountCash()
    await pickAndFill(w)
    await w.find('[data-testid="pay-submit"]').trigger('click')
    await flushPromises()
    expect(w.find('[data-testid="pay-error"]').text()).toContain('Server bilan aloqa yo')
    expect(w.find('[data-testid="pay-submit"]').text()).toBe('Qayta urinish')
    await w.find('[data-testid="pay-submit"]').trigger('click')
    await flushPromises()
    const [a, b] = createPayment.mock.calls.map((c) => c[0])
    expect(b.idempotencyKey).toBe(a.idempotencyKey)
    expect(w.find('[data-testid="received-banner"]').exists()).toBe(true)
  })

  it('server rad etsa (403/409) uning xabari aynan ko`rsatiladi', async () => {
    createPayment.mockRejectedValueOnce(
      new ApiError('CASH_DAY_CLOSED', 'Kassa kuni (2026-12-07) yopilgan', 409),
    )
    const w = await mountCash()
    await pickAndFill(w)
    await w.find('[data-testid="pay-submit"]').trigger('click')
    await flushPromises()
    expect(w.find('[data-testid="pay-error"]').text()).toContain('Kassa kuni (2026-12-07) yopilgan')
  })

  it('noto`g`ri summa (0, 100 mln dan katta): tugma o`chiq, so`rov yo`q', async () => {
    const w = await mountCash()
    const opts = await searchAndPick(w)
    await opts[0]!.trigger('click')
    const submit = () => w.find('[data-testid="pay-submit"]').element as HTMLButtonElement
    await setAmount(w, '0')
    expect(submit().disabled).toBe(true)
    await setAmount(w, '100000001')
    expect(submit().disabled).toBe(true)
    await setAmount(w, '100000000')
    expect(submit().disabled).toBe(false)
    expect(createPayment).not.toHaveBeenCalled()
  })
})

describe('Kassa: ruxsat bo`yicha tugmalar', () => {
  const closeBtn = () => document.body.querySelector<HTMLButtonElement>('[data-testid="close-day"]')

  it('finance.cash: to`lov va "Kunni yopish" bor; storno faqat o`z, bugungi, chegaradagi to`lovda', async () => {
    const w = await mountCash({ permissions: ['finance.cash'] })
    expect(w.find('[data-testid="pay-blocked"]').exists()).toBe(false)
    expect(closeBtn()).not.toBeNull()
    expect(closeBtn()!.disabled).toBe(false)
    expect(w.find('[data-testid="cashday-chip"]').text()).toContain('Kassa kuni ochiq')
    const rows = w.findAll('[data-testid="today-row"]')
    expect(rows).toHaveLength(3)
    // 1-qator: o`z to`lovi, 3 mln > chegara 1 mln: storno yo`q; ochish/chop bor
    const menu = async (i: number) => {
      const trig = rows[i]!.find('[data-testid="today-menu"]')
      if (!trig.exists()) return []
      await trig.trigger('click')
      await flushPromises()
      const keys = Array.from(document.body.querySelectorAll('[role="menuitem"]')).map((e) =>
        e.getAttribute('data-testid'),
      )
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
      await trig.trigger('click')
      return keys
    }
    expect(await menu(0)).toContain('menu-item-print')
    expect(await menu(0)).not.toContain('menu-item-reverse')
    expect(await menu(1)).not.toContain('menu-item-reverse')
  })

  it('finance.cash: o`z to`lovi chegaradan kichik bo`lsa storno ko`rinadi', async () => {
    dailyReport.mockResolvedValue(
      report({
        payments: [
          { ...report().payments[0]!, amount: 500_000, id: 'small' },
          { ...report().payments[1]!, amount: 500_000, id: 'others' },
        ],
      }),
    )
    const w = await mountCash({ permissions: ['finance.cash'] })
    const rows = w.findAll('[data-testid="today-row"]')
    await rows[0]!.find('[data-testid="today-menu"]').trigger('click')
    await flushPromises()
    expect(btn('menu-item-reverse')).not.toBeNull()
  })

  it('finance.approve: boshqalarning va katta to`lov uchun ham storno; storno qilingan qatorda yo`q', async () => {
    const w = await mountCash({ permissions: ['finance.cash', 'finance.approve'] })
    const rows = w.findAll('[data-testid="today-row"]')
    await rows[1]!.find('[data-testid="today-menu"]').trigger('click')
    await flushPromises()
    expect(btn('menu-item-reverse')).not.toBeNull()
  })

  it('storno qilingan qatorda "Storno qilish" yo`q, belgi bor', async () => {
    const w = await mountCash({ permissions: ['finance.cash', 'finance.approve'] })
    const rows = w.findAll('[data-testid="today-row"]')
    expect(rows[2]!.text()).toContain('storno')
    await rows[2]!.find('[data-testid="today-menu"]').trigger('click')
    await flushPromises()
    expect(btn('menu-item-reverse')).toBeNull()
    expect(btn('menu-item-print')).not.toBeNull()
  })

  it('faqat finance.approve (cash yo`q): kunlik ro`yxat yo`q (backend ruxsat bermaydi), to`lov bloklangan', async () => {
    const w = await mountCash({ permissions: ['finance.approve'] })
    expect(w.find('[data-testid="today-panel"]').exists()).toBe(false)
    expect(dailyReport).not.toHaveBeenCalled()
    expect(w.find('[data-testid="pay-blocked"]').text()).toContain('finance.cash')
  })

  it('storno: sabab 3 belgidan kam bo`lsa yuborilmaydi; server 403 sababi aynan ko`rsatiladi', async () => {
    reverseEntry.mockRejectedValueOnce(
      new ApiError('FORBIDDEN', "O'z to'lovingizni faqat shu kuni storno qila olasiz", 403),
    )
    const w = await mountCash({ permissions: ['finance.cash', 'finance.approve'] })
    const rows = w.findAll('[data-testid="today-row"]')
    await rows[0]!.find('[data-testid="today-menu"]').trigger('click')
    await flushPromises()
    btn('menu-item-reverse')!.click()
    await flushPromises()
    const reason = document.body.querySelector<HTMLTextAreaElement>(
      '[data-testid="reverse-reason"]',
    )!
    reason.value = 'ab'
    reason.dispatchEvent(new Event('input'))
    await flushPromises()
    expect(btn('reverse-submit')!.disabled).toBe(true)
    reason.value = 'summa xato kiritilgan'
    reason.dispatchEvent(new Event('input'))
    await flushPromises()
    btn('reverse-submit')!.click()
    await flushPromises()
    expect(reverseEntry).toHaveBeenCalledWith('p1', 'summa xato kiritilgan')
    expect(document.body.querySelector('[data-testid="reverse-error"]')!.textContent).toContain(
      'faqat shu kuni storno qila olasiz',
    )
  })

  it('finance.view: to`lov bloklangan, "Kunni yopish" yo`q, bugungi ro`yxat yo`q', async () => {
    const w = await mountCash({ permissions: ['finance.view'] })
    expect(closeBtn()).toBeNull()
    expect(w.find('[data-testid="today-panel"]').exists()).toBe(false)
    expect(dailyReport).not.toHaveBeenCalled()
    expect(w.find('[data-testid="pay-blocked"]').exists()).toBe(true)
  })

  it('finance.reports: bugungi tushum ko`rinadi, to`lov qabul qilib bo`lmaydi', async () => {
    const w = await mountCash({ permissions: ['finance.reports'] })
    expect(w.find('[data-testid="today-panel"]').exists()).toBe(true)
    expect(w.find('[data-testid="pay-blocked"]').exists()).toBe(true)
    expect(closeBtn()).toBeNull()
  })

  it('superadmin maktab tanlamagan: hech narsa yuklanmaydi, izoh ko`rinadi, yozish yo`q', async () => {
    const w = await mountCash({ role: 'superadmin', permissions: [], schoolId: null })
    expect(w.find('[data-testid="notice-needs-school"]').exists()).toBe(true)
    expect(w.find('[data-testid="payment-card"]').exists()).toBe(false)
    expect(dailyReport).not.toHaveBeenCalled()
    expect(closeBtn()!.disabled).toBe(true)
  })

  it('superadmin maktab tanlagan: yozish mumkin; maktabda moliya o`chiq bo`lsa izoh va tugmalar o`chiq', async () => {
    const on = await mountCash({ role: 'superadmin', permissions: [], schoolId: 's1' })
    expect(on.find('[data-testid="notice-finance-off"]').exists()).toBe(false)
    expect(on.find('[data-testid="pay-blocked"]').exists()).toBe(false)
    expect(closeBtn()!.disabled).toBe(false)
    on.unmount()
    wrapper = null
    document.body.innerHTML = ''

    const off = await mountCash({
      role: 'superadmin',
      permissions: [],
      schoolId: 's1',
      enabled: false,
    })
    expect(off.find('[data-testid="notice-finance-off"]').exists()).toBe(true)
    expect(off.find('[data-testid="pay-blocked"]').exists()).toBe(true)
    expect(closeBtn()!.disabled).toBe(true)
  })
})
