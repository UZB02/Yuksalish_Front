import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'
import uz from '@/locales/uz.json'
import { ApiError } from '@/api/errors'
import type { ContractDetail } from '@/api/finance.api'
import type { Role, User } from '@/api/types'
import { useAuthStore } from '@/stores/auth'
import { useSchoolContextStore } from '@/stores/school-context'
import { useToast } from '@/composables/useToast'
import ContractView from './ContractView.vue'

const contract = vi.fn()
const months = vi.fn()
const activate = vi.fn()
const terminate = vi.fn()
const recalcPreview = vi.fn()
const getSettings = vi.fn()
const contractPdf = vi.fn()
const setPayerDoc = vi.fn()

vi.mock('@/api/finance.api', () => ({
  financeApi: {
    contract: (...a: unknown[]) => contract(...a),
    contractPdf: (...a: unknown[]) => contractPdf(...a),
    setPayerDoc: (...a: unknown[]) => setPayerDoc(...a),
    months: (...a: unknown[]) => months(...a),
    activateContract: (...a: unknown[]) => activate(...a),
    terminateContract: (...a: unknown[]) => terminate(...a),
    recalcPreview: (...a: unknown[]) => recalcPreview(...a),
    cancelContract: vi.fn(),
    revokeDiscount: vi.fn(),
    createAmendment: vi.fn(),
    createDiscount: vi.fn(),
    recalcConfirm: vi.fn(),
  },
}))
vi.mock('@/api/settings.api', () => ({
  settingsApi: { get: (...a: unknown[]) => getSettings(...a) },
}))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })

const C = (over: Partial<ContractDetail> = {}): ContractDetail => ({
  id: 'c1',
  number: 'SH-2026-0142',
  studentId: 'st1',
  student: { id: 'st1', fullName: 'Aliyev Jasur', className: '7-B' },
  academicYearId: 'y1',
  feePlanId: 'p1',
  feePlanName: '5–9 sinflar',
  monthlyAmount: 1_650_000,
  startPeriod: '2026-09',
  endPeriod: '2027-05',
  startDate: '2026-09-01',
  endDate: '2027-05-31',
  status: 'active',
  currentDiscountPercent: 20,
  recalcPendingAt: null,
  payerLinkId: null,
  signedAt: null,
  terminatedAt: null,
  terminationReason: null,
  amendments: [
    {
      id: 'a1',
      number: '1',
      effectiveFrom: '2026-11',
      monthlyAmount: 1_650_000,
      reason: 'Indeksatsiya',
      createdAt: '2026-12-05T10:00:00Z',
    },
  ],
  discounts: [
    {
      id: 'd1',
      contractId: 'c1',
      studentId: 'st1',
      percent: 20,
      periods: ['2026-10', '2026-11'],
      kind: 'sibling',
      reason: 'Aka-uka',
      status: 'active',
    } as ContractDetail['discounts'][number],
  ],
  ...over,
})

let wrapper: VueWrapper | null = null
async function mountPage(
  opts: {
    role?: Role
    permissions?: string[]
    c?: ContractDetail
    fields?: { pinfl: boolean; passport: boolean }
  } = {},
) {
  const { role = 'school_admin', permissions = ['finance.view'] } = opts
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().setSession('t', { id: 'u1', role, schoolId: 's1', permissions } as unknown as User)
  if (role === 'superadmin') useSchoolContextStore().select('s1')
  getSettings.mockResolvedValue({
    effective: {
      enabled: true,
      twoPersonThreshold: 1_000_000,
      cashDayClosing: true,
      contractFields: opts.fields ?? { pinfl: false, passport: false },
    },
  })
  contract.mockResolvedValue(opts.c ?? C())
  months.mockResolvedValue({
    contractId: 'c1',
    months: [
      { period: '2026-09', due: 1_500_000, paid: 1_500_000, status: 'paid', dueDate: '2026-09-10' },
      { period: '2026-10', due: 1_500_000, paid: 0, status: 'debt', dueDate: '2026-10-10' },
    ],
    opening: null,
    advance: 0,
    balance: 1_500_000,
  })
  const empty = { template: '<div />' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/finance/contracts', name: 'finance-contracts', component: empty },
      { path: '/finance/contracts/:id', name: 'finance-contract', component: ContractView },
      { path: '/finance/students/:id', name: 'finance-student', component: empty },
    ],
  })
  await router.push('/finance/contracts/c1')
  await router.isReady()
  wrapper = mount(ContractView, {
    global: { plugins: [pinia, i18n, router] },
    attachTo: document.body,
  })
  await flushPromises()
  return wrapper
}
const has = (id: string) => document.body.querySelector(`[data-testid="${id}"]`) !== null
const el = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`)

beforeEach(() => {
  for (const m of [
    contract,
    months,
    activate,
    terminate,
    recalcPreview,
    getSettings,
    contractPdf,
    setPayerDoc,
  ])
    m.mockReset()
  recalcPreview.mockResolvedValue({
    rows: [],
    months: 0,
    total: 0,
    absTotal: 0,
    threshold: 500_000,
    requiresSuperadmin: false,
  })
})
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  document.body.innerHTML = ''
  for (const t of [...useToast().toasts]) useToast().dismiss(t.id)
})

describe('Shartnoma sahifasi: ruxsatga qarab tugmalar', () => {
  it('faqat finance.view: yozish tugmalari yo`q, o`quvchi kartasi bor', async () => {
    await mountPage()
    expect(el('contract-title')!.textContent).toContain('Aliyev Jasur')
    for (const id of ['act-amend', 'act-discount', 'act-terminate', 'act-activate', 'act-cancel'])
      expect(has(id), id).toBe(false)
    expect(has('act-student')).toBe(true)
    expect(has('discount-revoke')).toBe(false)
  })

  it('finance.manage (faol shartnoma): Summani yangilash + Tugatish bor, Chegirma yo`q', async () => {
    await mountPage({ permissions: ['finance.view', 'finance.manage'] })
    expect(has('act-amend')).toBe(true)
    expect(has('act-terminate')).toBe(true)
    expect(has('act-discount')).toBe(false)
    expect(has('act-activate')).toBe(false)
    expect(has('discount-revoke')).toBe(false)
  })

  it('superadmin: Chegirma qo`shish va chegirmani bekor qilish ko`rinadi', async () => {
    await mountPage({ role: 'superadmin', permissions: [] })
    expect(has('act-discount')).toBe(true)
    expect(has('discount-revoke')).toBe(true)
  })

  it('qoralama: Faollashtirish va Bekor qilish; faol amallari yo`q; o`tgan oy ogohlantirishi', async () => {
    await mountPage({
      permissions: ['finance.view', 'finance.manage'],
      c: C({ status: 'draft', startPeriod: '2020-01', discounts: [], amendments: [] }),
    })
    expect(has('act-activate')).toBe(true)
    expect(has('act-cancel')).toBe(true)
    expect(has('act-amend')).toBe(false)
    expect(has('act-terminate')).toBe(false)
    expect(has('past-warning')).toBe(true)
  })

  it('faollashtirish xatosi (403) server matni bilan ko`rsatiladi', async () => {
    activate.mockRejectedValue(
      new ApiError('FORBIDDEN', "O'tgan oylar uchun finance.approve kerak", 403),
    )
    await mountPage({
      permissions: ['finance.view', 'finance.manage'],
      c: C({ status: 'draft', startPeriod: '2020-01' }),
    })
    el('act-activate')!.click()
    await flushPromises()
    el('activate-confirm')!.click()
    await flushPromises()
    expect(el('activate-error')!.textContent).toContain('finance.approve kerak')
  })
})

describe('Qayta hisob belgisi va oqimi', () => {
  const pending = () => C({ recalcPendingAt: '2026-12-06T10:00:00Z' })

  it('banner: approve egasiga "Ko`rib chiqish", boshqasiga "finance.approve egasi tasdiqlaydi"', async () => {
    await mountPage({ permissions: ['finance.view', 'finance.manage'], c: pending() })
    expect(has('recalc-banner')).toBe(true)
    expect(has('recalc-open')).toBe(false)
    expect(el('recalc-owner-note')!.textContent).toContain('finance.approve')
    wrapper!.unmount()
    document.body.innerHTML = ''
    await mountPage({ permissions: ['finance.view', 'finance.approve'], c: pending() })
    expect(has('recalc-open')).toBe(true)
    expect(has('recalc-owner-note')).toBe(false)
  })

  it('belgi yo`q bo`lsa banner ham yo`q', async () => {
    await mountPage({ permissions: ['finance.view', 'finance.approve'] })
    expect(has('recalc-banner')).toBe(false)
  })

  async function terminateWith(permissions: string[]) {
    terminate.mockResolvedValue({ ...C({ status: 'terminated' }), needsRecalc: true })
    await mountPage({ permissions })
    el('act-terminate')!.click()
    await flushPromises()
    const ta = el('reverse-reason') as HTMLTextAreaElement
    ta.value = 'oila ko`chdi'
    ta.dispatchEvent(new Event('input'))
    await flushPromises()
    el('reverse-submit')!.click()
    await flushPromises()
  }

  it('needsRecalc=true + finance.approve: qayta hisob oynasi darhol ochiladi', async () => {
    await terminateWith(['finance.view', 'finance.manage', 'finance.approve'])
    expect(terminate).toHaveBeenCalledWith('c1', { reason: 'oila ko`chdi' })
    expect(recalcPreview).toHaveBeenCalledWith('c1')
    expect(has('recalc-confirm')).toBe(true)
  })

  it('needsRecalc=true + approve yo`q: oyna ochilmaydi, "kutilmoqda" xabari', async () => {
    await terminateWith(['finance.view', 'finance.manage'])
    expect(terminate).toHaveBeenCalled()
    expect(recalcPreview).not.toHaveBeenCalled()
    expect(has('recalc-confirm')).toBe(false)
    expect(useToast().toasts.some((i) => i.message.includes('Qayta hisob kutilmoqda'))).toBe(true)
  })
})

describe('Shartnoma PDF va to`lovchi hujjati (F4b)', () => {
  const both = { pinfl: true, passport: true }
  const withDoc = (p: string | null, s: string | null) => C({ payerDoc: { pinfl: p, passport: s } })

  it('PDF tugmasi finance.view bilan bor; bosilsa blob so`raladi', async () => {
    contractPdf.mockResolvedValue(new Blob(['x'], { type: 'application/pdf' }))
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    URL.createObjectURL = vi.fn(() => 'blob:x')
    URL.revokeObjectURL = vi.fn()
    await mountPage()
    expect(has('act-pdf')).toBe(true)
    el('act-pdf')!.click()
    await flushPromises()
    expect(contractPdf).toHaveBeenCalledWith('c1')
    open.mockRestore()
  })

  it('PDF xatosi toast sifatida chiqadi', async () => {
    contractPdf.mockRejectedValue(new ApiError('NOT_FOUND', 'topilmadi', 404))
    vi.spyOn(window, 'open').mockReturnValue(null)
    await mountPage()
    el('act-pdf')!.click()
    await flushPromises()
    expect(useToast().toasts.length).toBeGreaterThan(0)
  })

  it('contractFields o`chiq bo`lsa blok yo`q', async () => {
    await mountPage({ permissions: ['finance.view', 'finance.manage'] })
    expect(has('payer-doc')).toBe(false)
  })

  it('faqat yoqilgan maydonlar maska bilan; to`liq qiymat yo`q', async () => {
    await mountPage({
      fields: { pinfl: true, passport: false },
      c: withDoc('****1234', 'AA*****67'),
    })
    expect(el('payerdoc-pinfl-value')!.textContent).toContain('****1234')
    expect(has('payerdoc-passport-value')).toBe(false)
  })

  it('finance.manage yo`q: "O`zgartirish" tugmasi yo`q, blok ko`rinadi', async () => {
    await mountPage({ fields: both, c: withDoc(null, null) })
    expect(has('payer-doc')).toBe(true)
    expect(has('payerdoc-open')).toBe(false)
  })

  it('modal: noto`g`ri format yuborilmaydi; to`g`ri bo`lsa katta harf bilan PATCH', async () => {
    setPayerDoc.mockResolvedValue({ pinfl: '****1234', passport: 'AA*****67' })
    await mountPage({
      permissions: ['finance.view', 'finance.manage'],
      fields: both,
      c: withDoc(null, null),
    })
    el('payerdoc-open')!.click()
    await flushPromises()
    const pinfl = el('payerdoc-pinfl') as HTMLInputElement
    const pass = el('payerdoc-passport') as HTMLInputElement
    pinfl.value = '123'
    pinfl.dispatchEvent(new Event('input'))
    await flushPromises()
    expect((el('payerdoc-submit') as HTMLButtonElement).disabled).toBe(true)
    pinfl.value = '12345678901234'
    pinfl.dispatchEvent(new Event('input'))
    pass.value = 'aa1234567'
    pass.dispatchEvent(new Event('input'))
    await flushPromises()
    el('payerdoc-submit')!.click()
    await flushPromises()
    expect(setPayerDoc).toHaveBeenCalledWith('c1', {
      pinfl: '12345678901234',
      passport: 'AA1234567',
    })
    expect(el('payerdoc-pinfl-value')!.textContent).toContain('****1234')
    expect(document.body.textContent).not.toContain('12345678901234')
  })

  it('"O`chirish" null yuboradi', async () => {
    setPayerDoc.mockResolvedValue({ pinfl: null, passport: null })
    await mountPage({
      permissions: ['finance.view', 'finance.manage'],
      fields: { pinfl: true, passport: false },
      c: withDoc('****1234', null),
    })
    el('payerdoc-open')!.click()
    await flushPromises()
    el('payerdoc-clear-pinfl')!.click()
    await flushPromises()
    expect(setPayerDoc).toHaveBeenCalledWith('c1', { pinfl: null })
  })
})
