import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'
import uz from '@/locales/uz.json'
import { ApiError } from '@/api/errors'
import type { Role, User } from '@/api/types'
import { useAuthStore } from '@/stores/auth'
import ContractsView from './ContractsView.vue'

const contractList = vi.fn()
const classesList = vi.fn()
const yearsList = vi.fn()
const getSettings = vi.fn()

vi.mock('@/api/finance.api', () => ({
  financeApi: {
    classes: (...a: unknown[]) => classesList(...a),
    contractList: (...a: unknown[]) => contractList(...a),
    search: vi.fn().mockResolvedValue([]),
    feePlans: vi.fn().mockResolvedValue({ items: [], meta: {} }),
    createContract: vi.fn(),
  },
}))
vi.mock('@/api/academicYears.api', () => ({
  academicYearsApi: { list: (...a: unknown[]) => yearsList(...a) },
}))
vi.mock('@/api/settings.api', () => ({
  settingsApi: { get: (...a: unknown[]) => getSettings(...a) },
}))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })
const item = (over: Record<string, unknown> = {}) => ({
  id: 'c1',
  number: 'SH-2026-0142',
  studentId: 'st1',
  student: { id: 'st1', fullName: 'Aliyev Jasur', className: '7-B' },
  feePlanId: 'p1',
  feePlanName: '5–9 sinflar',
  monthlyAmount: 1_650_000,
  startPeriod: '2026-09',
  endPeriod: '2027-05',
  startDate: '2026-09-01',
  endDate: null,
  status: 'active',
  currentDiscountPercent: 20,
  recalcPendingAt: '2026-12-06T10:00:00Z',
  payerLinkId: null,
  signedAt: null,
  terminatedAt: null,
  terminationReason: null,
  ...over,
})

let wrapper: VueWrapper | null = null
async function mountList(permissions = ['finance.view'], classesFail = false) {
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
  contractList.mockResolvedValue({
    items: [item()],
    meta: { page: 1, limit: 20, total: 45, totalPages: 3 },
  })
  if (classesFail) classesList.mockRejectedValue(new ApiError('FORBIDDEN', 'Ruxsat yo`q', 403))
  else classesList.mockResolvedValue([{ id: 'k1', name: '7-B', grade: 7, academicYearId: 'y1' }])
  yearsList.mockResolvedValue({
    items: [{ id: 'y1', name: '2026-2027', isActive: true }],
    meta: {},
  })
  const empty = { template: '<div />' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/finance/contracts', name: 'finance-contracts', component: ContractsView },
      { path: '/finance/contracts/:id', name: 'finance-contract', component: empty },
    ],
  })
  await router.push('/finance/contracts')
  await router.isReady()
  wrapper = mount(ContractsView, {
    global: { plugins: [pinia, i18n, router] },
    attachTo: document.body,
  })
  await flushPromises()
  return wrapper
}
const last = () => contractList.mock.calls.at(-1)![0]
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
async function setSelect(testid: string, value: string) {
  const s = document.body.querySelector<HTMLSelectElement>(`[data-testid="${testid}"]`)!
  s.value = value
  s.dispatchEvent(new Event('change'))
  await flushPromises()
}

beforeEach(() => {
  for (const m of [contractList, classesList, yearsList, getSettings]) m.mockReset()
})
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  document.body.innerHTML = ''
})

describe('Shartnomalar ro`yxati', () => {
  it('qator: raqam havolasi, o`quvchi+sinf, tarif, chegirma %, sariq "Qayta hisob kutilmoqda"', async () => {
    const w = await mountList()
    expect(contractList).toHaveBeenCalledTimes(1)
    expect(last()).toMatchObject({ page: 1, limit: 20 })
    expect(last().recalcPending).toBeUndefined()
    const t = w.text()
    expect(t).toContain('SH-2026-0142')
    expect(t).toContain('Aliyev Jasur')
    expect(t).toContain('7-B')
    expect(t).toContain('−20%')
    expect(w.find('[data-testid="pending-badge"]').text()).toContain('Qayta hisob kutilmoqda')
    expect(w.find('[data-testid="contract-link"]').exists()).toBe(true)
  })

  it('qidiruv debounce bilan q ga o`tadi (har harfda emas)', async () => {
    const w = await mountList()
    contractList.mockClear()
    const input = w.find('[data-testid="contracts-search"]')
    await input.setValue('Al')
    await input.setValue('Aliyev')
    expect(contractList).not.toHaveBeenCalled()
    await sleep(450)
    await flushPromises()
    expect(contractList).toHaveBeenCalledTimes(1)
    expect(last()).toMatchObject({ q: 'Aliyev', page: 1 })
  })

  it('holat, sinf va "qayta hisob kutilmoqda" filtrlari so`rovga to`g`ri o`tadi', async () => {
    const w = await mountList()
    await setSelect('contracts-status', 'draft')
    expect(last()).toMatchObject({ status: 'draft', page: 1 })
    await setSelect('contracts-class', 'k1')
    expect(last()).toMatchObject({ status: 'draft', classId: 'k1' })
    const box = w.find('[data-testid="contracts-recalc"] input')
    await box.setValue(true)
    await flushPromises()
    expect(last()).toMatchObject({ status: 'draft', classId: 'k1', recalcPending: true })
    await setSelect('contracts-status', '')
    expect(last().status).toBeUndefined()
  })

  it('sahifalash: 2-sahifa so`raladi, filtr o`zgarsa 1-sahifaga qaytadi', async () => {
    const w = await mountList()
    const next = w.findAll('nav button').at(-1)!
    await next.trigger('click')
    await flushPromises()
    expect(last()).toMatchObject({ page: 2 })
    await setSelect('contracts-status', 'active')
    expect(last()).toMatchObject({ page: 1, status: 'active' })
  })

  it('sinflar ruxsati yo`q (403): sinf filtri yashiriladi, sahifa ishlaydi', async () => {
    await mountList(['finance.view'], true)
    expect(document.body.querySelector('[data-testid="contracts-class"]')).toBeNull()
    expect(document.body.querySelector('[data-testid="contracts-status"]')).not.toBeNull()
  })

  it('"Yangi shartnoma" faqat finance.manage + finance.view bilan', async () => {
    await mountList(['finance.view'])
    expect(document.body.querySelector('[data-testid="contract-create"]')).toBeNull()
    wrapper!.unmount()
    document.body.innerHTML = ''
    await mountList(['finance.view', 'finance.manage'])
    expect(document.body.querySelector('[data-testid="contract-create"]')).not.toBeNull()
  })

  it('"Summani yangilash" va "Ommaviy yaratish" faqat finance.manage + finance.view bilan', async () => {
    await mountList(['finance.view'])
    expect(document.body.querySelector('[data-testid="contract-bulk-amend"]')).toBeNull()
    expect(document.body.querySelector('[data-testid="contract-bulk-create"]')).toBeNull()
    wrapper!.unmount()
    document.body.innerHTML = ''
    await mountList(['finance.view', 'finance.manage'])
    expect(document.body.querySelector('[data-testid="contract-bulk-amend"]')).not.toBeNull()
    expect(document.body.querySelector('[data-testid="contract-bulk-create"]')).not.toBeNull()
  })

  it("Boshlang'ich qoldiq importi faqat finance.approve bilan", async () => {
    await mountList(['finance.view', 'finance.manage'])
    expect(document.body.querySelector('[data-testid="opening-import-open"]')).toBeNull()
    wrapper!.unmount()
    document.body.innerHTML = ''
    await mountList(['finance.view', 'finance.approve'])
    expect(document.body.querySelector('[data-testid="opening-import-open"]')).not.toBeNull()
  })
})
