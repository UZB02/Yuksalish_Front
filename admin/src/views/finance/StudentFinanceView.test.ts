import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'
import uz from '@/locales/uz.json'
import { ApiError } from '@/api/errors'
import type { LedgerRow, StudentMonths } from '@/api/finance.api'
import type { Role, User } from '@/api/types'
import { useAuthStore } from '@/stores/auth'
import { useSchoolContextStore } from '@/stores/school-context'
import StudentFinanceView from './StudentFinanceView.vue'

const balance = vi.fn()
const months = vi.fn()
const ledger = vi.fn()
const contracts = vi.fn()
const discounts = vi.fn()
const reverseEntry = vi.fn()
const createRefund = vi.fn()
const getSettings = vi.fn()

vi.mock('@/api/finance.api', () => ({
  financeApi: {
    balance: (...a: unknown[]) => balance(...a),
    months: (...a: unknown[]) => months(...a),
    ledger: (...a: unknown[]) => ledger(...a),
    contracts: (...a: unknown[]) => contracts(...a),
    discounts: (...a: unknown[]) => discounts(...a),
    reverseEntry: (...a: unknown[]) => reverseEntry(...a),
    createRefund: (...a: unknown[]) => createRefund(...a),
    receiptPdf: vi.fn(),
  },
}))
vi.mock('@/api/students.api', () => ({
  studentsApi: {
    get: vi.fn().mockResolvedValue({
      id: 'st1',
      fullName: 'Karimov Jasur',
      status: 'active',
      class: { id: 'c', name: '5-A' },
    }),
  },
}))
vi.mock('@/api/parents.api', () => ({ parentsApi: { forStudent: vi.fn() } }))
vi.mock('@/api/settings.api', () => ({
  settingsApi: { get: (...a: unknown[]) => getSettings(...a) },
}))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })
const NOW = new Date().toISOString()
const today = new Date().toISOString().slice(0, 10)

const MONTHS: StudentMonths = {
  contractId: 'c1',
  months: [
    { period: '2026-09', due: 3_500_000, paid: 3_500_000, status: 'paid', dueDate: '2026-09-10' },
    { period: '2026-10', due: 3_500_000, paid: 3_500_000, status: 'paid', dueDate: '2026-10-10' },
    { period: '2026-11', due: 3_500_000, paid: 0, status: 'debt', dueDate: '2026-11-10' },
    { period: '2026-12', due: 3_500_000, paid: 0, status: 'current', dueDate: '2026-12-10' },
    { period: '2027-01', due: 0, paid: 0, status: 'future', dueDate: '2027-01-10' },
  ],
  opening: null,
  advance: 0,
  balance: 7_000_000,
}

const row = (over: Partial<LedgerRow>): LedgerRow =>
  ({
    id: 'l1',
    studentId: 'st1',
    contractId: 'c1',
    type: 'payment',
    amount: -7_000_000,
    period: null,
    method: 'card_terminal',
    receiptNo: '2026-000118',
    idempotencyKey: null,
    reversesId: null,
    reversedById: null,
    reversed: false,
    note: null,
    createdBy: 'u1',
    actorType: 'user',
    actorRole: 'school_admin',
    businessDate: today,
    createdAt: NOW,
    balanceAfter: 0,
    createdByName: 'Aliyeva Nodira',
    ...over,
  }) as LedgerRow

const LEDGER: LedgerRow[] = [
  row({
    id: 'l5',
    type: 'charge',
    amount: 3_500_000,
    method: null,
    receiptNo: null,
    period: '2026-12',
    createdBy: null,
    createdByName: null,
    balanceAfter: 7_000_000,
  }),
  row({
    id: 'l4',
    type: 'reversal',
    amount: 350_000,
    receiptNo: null,
    reversesId: 'l3',
    note: 'summa xato',
    balanceAfter: 3_500_000,
  }),
  row({
    id: 'l3',
    amount: -350_000,
    receiptNo: '2026-000201',
    reversed: true,
    reversedById: 'l4',
    balanceAfter: 3_150_000,
  }),
  row({ id: 'l2', amount: -500_000, receiptNo: '2026-000150', balanceAfter: 3_500_000 }),
  row({
    id: 'l1',
    amount: -7_000_000,
    receiptNo: '2026-000118',
    createdBy: 'other',
    createdByName: 'Boshqa Kassir',
    balanceAfter: 0,
  }),
]

let wrapper: VueWrapper | null = null
async function mountCard(
  opts: {
    role?: Role
    permissions?: string[]
    schoolId?: string | null
    enabled?: boolean
    bal?: number
  } = {},
) {
  const {
    role = 'school_admin',
    permissions = ['finance.view'],
    enabled = true,
    bal = 7_000_000,
  } = opts
  const pinia = createPinia()
  setActivePinia(pinia)
  const auth = useAuthStore()
  const schoolId = opts.schoolId === undefined ? 's1' : opts.schoolId
  auth.setSession('t', { id: 'u1', role, schoolId, permissions } as unknown as User)
  if (role === 'superadmin') useSchoolContextStore().select(schoolId)
  getSettings.mockResolvedValue({
    effective: { enabled, twoPersonThreshold: 1_000_000, cashDayClosing: true },
  })
  balance.mockResolvedValue({ studentId: 'st1', balance: bal, lastEntryId: 'l5', updatedAt: NOW })
  months.mockResolvedValue({ ...MONTHS, balance: bal })
  ledger.mockResolvedValue({ items: LEDGER, meta: { page: 1, limit: 20, total: 5, totalPages: 1 } })
  contracts.mockResolvedValue({
    items: [
      {
        id: 'c1',
        number: '2026-0142',
        status: 'active',
        monthlyAmount: 3_500_000,
        startDate: '2026-09-01',
        endDate: '2027-05-31',
        payerLinkId: null,
      },
    ],
    meta: { page: 1, limit: 100, total: 1, totalPages: 1 },
  })
  discounts.mockResolvedValue({
    items: [
      {
        id: 'd1',
        contractId: 'c1',
        studentId: 'st1',
        percent: 10,
        periods: ['2026-12'],
        kind: 'sibling',
        reason: 'aka-uka',
        status: 'active',
      },
    ],
    meta: { page: 1, limit: 100, total: 1, totalPages: 1 },
  })
  const empty = { template: '<div />' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/finance/cash', name: 'finance-cash', component: empty },
      { path: '/finance/contracts/:id', name: 'finance-contract', component: empty },
      { path: '/finance/students/:id', name: 'finance-student', component: StudentFinanceView },
      { path: '/students/:id', name: 'student-profile', component: empty },
    ],
  })
  await router.push('/finance/students/st1')
  await router.isReady()
  wrapper = mount(StudentFinanceView, {
    global: { plugins: [pinia, i18n, router] },
    attachTo: document.body,
  })
  await flushPromises()
  return wrapper
}
const btn = (testid: string) =>
  document.body.querySelector<HTMLButtonElement>(`[data-testid="${testid}"]`)

beforeEach(() => {
  for (const m of [
    balance,
    months,
    ledger,
    contracts,
    discounts,
    reverseEntry,
    createRefund,
    getSettings,
  ])
    m.mockReset()
})
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  document.body.innerHTML = ''
})

describe("O'quvchi moliya kartasi: ma'lumot", () => {
  it('sarlavha, ko`rsatkichlar, oylar chizig`i va jurnal ko`rinadi', async () => {
    // "Keyingi muddat" bugungi sanaga bog'liq: kechikkan noyabr emas, kelayotgan dekabr
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-07T10:00:00'))
    onTestFinished(() => {
      vi.useRealTimers()
    })
    const w = await mountCard()
    expect(w.text()).toContain('Karimov Jasur')
    expect(w.find('[data-testid="student-subtitle"]').text()).toContain('5-A')
    expect(w.find('[data-testid="student-subtitle"]').text()).toContain('2026-0142')
    const strip = w.find('[data-testid="balance-strip"]')
    expect(strip.find('[data-testid="kpi-balance"]').text()).toContain('7 000 000')
    expect(strip.text()).toContain('qarz')
    expect(strip.text()).toContain('1 oy kechikkan')
    expect(strip.text()).toContain('chegirma 10%')
    expect(strip.find('[data-testid="kpi-next"]').text()).toBe('10-dekabr')
    // yil bo`yi: 7 mln / 14 mln = 50%
    expect(strip.text()).toContain('50%')
    const cells = w.findAll('[data-testid="month-cell"]')
    expect(cells.map((c) => c.attributes('data-status'))).toEqual([
      'paid',
      'paid',
      'debt',
      'current',
      'future',
    ])
    const rows = w.findAll('[data-testid="ledger-row"]')
    expect(rows).toHaveLength(5)
    expect(rows[2]!.attributes('data-reversed')).toBe('true')
    expect(rows[2]!.text()).toContain('storno')
    expect(rows[1]!.text()).toContain('summa xato')
    expect(rows[1]!.text()).toContain('→ 2026-000201')
    expect(rows[0]!.text()).toContain('tizim')
  })

  it('tablar: Hisoblashlar va Chegirmalar (faqat o`qish)', async () => {
    const w = await mountCard()
    await w.find('[data-testid="tab-months"]').trigger('click')
    expect(w.findAll('[data-testid="months-row"]')).toHaveLength(5)
    await w.find('[data-testid="tab-discounts"]').trigger('click')
    expect(w.find('[data-testid="discounts-list"]').text()).toContain('10%')
    expect(w.find('[data-testid="discounts-list"]').text()).toContain('Aka-uka')
    expect(w.find('[data-testid="discounts-list"]').find('button').exists()).toBe(false)
  })

  it('qayta yuklash xatosida eski ma`lumot ko`rinib turadi', async () => {
    const w = await mountCard()
    balance.mockRejectedValue(new ApiError('FORBIDDEN', "Moliya o'chirilgan", 403))
    await w.find('[data-testid="student-refresh"]').trigger('click')
    await flushPromises()
    // allaqachon yuklangan ma`lumot saqlanadi (balance bor)
    expect(w.find('[data-testid="balance-strip"]').exists()).toBe(true)
  })
})

describe("O'quvchi moliya kartasi: ruxsat bo`yicha tugmalar", () => {
  it("Boshlang'ich qoldiq menyusi faqat finance.approve bilan va oynani ochadi", async () => {
    const w = await mountCard({ permissions: ['finance.view'] })
    await w.find('[data-testid="student-menu"]').trigger('click')
    await flushPromises()
    expect(btn('menu-item-opening')).toBeNull()
    w.unmount()
    document.body.innerHTML = ''
    ledger.mockResolvedValue({
      items: LEDGER,
      meta: { page: 1, limit: 100, total: 5, totalPages: 1 },
    })
    const w2 = await mountCard({ permissions: ['finance.view', 'finance.approve'] })
    await w2.find('[data-testid="student-menu"]').trigger('click')
    await flushPromises()
    expect(btn('menu-item-opening')).not.toBeNull()
    btn('menu-item-opening')!.click()
    await flushPromises()
    expect(document.body.querySelector('[data-testid="opening-submit"]')).not.toBeNull()
  })

  it('finance.view: faqat ko`rish — "Qaytarish", "To`lov qabul qilish" yo`q, jurnalda storno yo`q', async () => {
    const w = await mountCard({ permissions: ['finance.view'] })
    expect(btn('open-refund')).toBeNull()
    expect(w.find('[data-testid="pay-link"]').exists()).toBe(false)
    expect(w.find('[data-testid="pay-link-disabled"]').exists()).toBe(false)
    // chop etish menyusi: storno qilinmagan 2 ta to'lov qatorida (storno qilingan qatorda belgi)
    expect(w.findAll('[data-testid="ledger-menu"]')).toHaveLength(2)
    await w.findAll('[data-testid="ledger-menu"]')[0]!.trigger('click')
    await flushPromises()
    expect(btn('menu-item-reverse')).toBeNull()
    expect(btn('menu-item-print')).not.toBeNull()
  })

  it('finance.cash (+view): "To`lov qabul qilish" Kassaga ?studentId bilan; faqat o`z bugungi kichik to`lovda storno', async () => {
    const w = await mountCard({ permissions: ['finance.view', 'finance.cash'] })
    const link = w.find('[data-testid="pay-link"]')
    expect(link.exists()).toBe(true)
    expect(link.attributes('href')).toBe('/finance/cash?studentId=st1')
    expect(btn('open-refund')).toBeNull()
    const trigs = w.findAll('[data-testid="ledger-menu"]')
    // payment qatorlari: l2 (o`z, 500 000, bugun) -> storno bor; l1 (boshqaniki) -> yo`q
    await trigs[0]!.trigger('click')
    await flushPromises()
    expect(btn('menu-item-reverse')).not.toBeNull()
  })

  it('finance.cash: boshqaning to`lovida storno yo`q', async () => {
    const w = await mountCard({ permissions: ['finance.view', 'finance.cash'] })
    const trigs = w.findAll('[data-testid="ledger-menu"]')
    await trigs[trigs.length - 1]!.trigger('click')
    await flushPromises()
    expect(btn('menu-item-reverse')).toBeNull()
  })

  it('finance.approve: "Qaytarish" faqat avans bo`lsa; boshqaning to`lovida ham storno bor', async () => {
    const w = await mountCard({ permissions: ['finance.view', 'finance.approve'], bal: 7_000_000 })
    expect(btn('open-refund')!.disabled).toBe(true) // qarz bor, avans yo`q
    const trigs = w.findAll('[data-testid="ledger-menu"]')
    await trigs[trigs.length - 1]!.trigger('click')
    await flushPromises()
    expect(btn('menu-item-reverse')).not.toBeNull()
    wrapper?.unmount()
    document.body.innerHTML = ''
    const adv = await mountCard({ permissions: ['finance.view', 'finance.approve'], bal: -500_000 })
    expect(btn('open-refund')!.disabled).toBe(false)
    expect(adv.find('[data-testid="kpi-balance"]').text()).toContain('avans')
  })

  it('maktab tanlamagan superadmin: so`rov yo`q, izoh ko`rinadi, yozish tugmalari yo`q/o`chiq', async () => {
    const w = await mountCard({ role: 'superadmin', permissions: [], schoolId: null })
    expect(balance).not.toHaveBeenCalled()
    expect(w.find('[data-testid="notice-needs-school"]').exists()).toBe(true)
    expect(w.find('[data-testid="pay-link"]').exists()).toBe(false)
    expect(w.find('[data-testid="pay-link-disabled"]').exists()).toBe(true)
    expect(btn('open-refund')!.disabled).toBe(true)
  })

  it('superadmin, moliya o`chiq maktab: ma`lumot ko`rinadi, yozish tugmalari o`chiq', async () => {
    const w = await mountCard({
      role: 'superadmin',
      permissions: [],
      schoolId: 's1',
      enabled: false,
    })
    expect(w.find('[data-testid="notice-finance-off"]').exists()).toBe(true)
    expect(w.find('[data-testid="balance-strip"]').exists()).toBe(true)
    expect(w.find('[data-testid="pay-link"]').exists()).toBe(false)
    expect(w.find('[data-testid="pay-link-disabled"]').exists()).toBe(true)
    expect(btn('open-refund')!.disabled).toBe(true)
    const trigs = w.findAll('[data-testid="ledger-menu"]')
    await trigs[0]!.trigger('click')
    await flushPromises()
    expect(btn('menu-item-reverse')).toBeNull()
  })
})

describe('Qaytarish (refund)', () => {
  async function openRefund() {
    const w = await mountCard({ permissions: ['finance.view', 'finance.approve'], bal: -2_000_000 })
    btn('open-refund')!.click()
    await flushPromises()
    return w
  }
  const modalInput = () =>
    document.body.querySelector<HTMLInputElement>('[data-testid="money-input"]')!
  async function fill(amount: string, reason: string) {
    modalInput().value = amount
    modalInput().dispatchEvent(new Event('input'))
    const r = document.body.querySelector<HTMLTextAreaElement>('[data-testid="refund-reason"]')!
    r.value = reason
    r.dispatchEvent(new Event('input'))
    await flushPromises()
  }

  it('summa avansdan oshsa yuborilmaydi; to`g`ri bo`lsa idempotencyKey bilan yuboriladi', async () => {
    createRefund.mockResolvedValue({})
    await openRefund()
    await fill('2500000', 'ota-ona talabi')
    expect(btn('refund-submit')!.disabled).toBe(true)
    await fill('2000000', 'ab')
    expect(btn('refund-submit')!.disabled).toBe(true)
    await fill('2000000', 'ota-ona talabi')
    expect(btn('refund-submit')!.disabled).toBe(false)
    btn('refund-submit')!.click()
    btn('refund-submit')!.click()
    await flushPromises()
    expect(createRefund).toHaveBeenCalledTimes(1)
    expect(createRefund.mock.calls[0]![0]).toMatchObject({
      studentId: 'st1',
      amount: 2_000_000,
      method: 'cash',
      reason: 'ota-ona talabi',
      idempotencyKey: expect.stringMatching(/^[0-9a-f-]{36}$/),
    })
  })

  it('tarmoq xatosidan keyin qayta yuborish SHU kalit bilan; server xabari aynan ko`rsatiladi', async () => {
    createRefund
      .mockRejectedValueOnce(new ApiError('NETWORK', 'timeout', 0))
      .mockRejectedValueOnce(
        new ApiError('FORBIDDEN', 'Qaytarish chegaradan katta: faqat superadmin', 403),
      )
    await openRefund()
    await fill('1000000', 'xato to`lov')
    btn('refund-submit')!.click()
    await flushPromises()
    btn('refund-submit')!.click()
    await flushPromises()
    const [a, b] = createRefund.mock.calls.map((c) => c[0])
    expect(b.idempotencyKey).toBe(a.idempotencyKey)
    expect(document.body.querySelector('[data-testid="refund-error"]')!.textContent).toContain(
      'faqat superadmin',
    )
    // summa o`zgarsa yangi kalit
    await fill('900000', 'xato to`lov')
    createRefund.mockResolvedValueOnce({})
    btn('refund-submit')!.click()
    await flushPromises()
    expect(createRefund.mock.calls[2]![0].idempotencyKey).not.toBe(a.idempotencyKey)
  })
})
