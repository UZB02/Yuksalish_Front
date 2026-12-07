import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'
import uz from '@/locales/uz.json'
import type { Role, User } from '@/api/types'
import { useAuthStore } from '@/stores/auth'
import DebtorsView from './DebtorsView.vue'

const debtors = vi.fn()
const getSettings = vi.fn()
const downloadFile = vi.fn()

vi.mock('@/api/finance.api', () => ({
  financeApi: { debtors: (...a: unknown[]) => debtors(...a) },
}))
vi.mock('@/api/download', () => ({
  downloadFile: (...a: unknown[]) => downloadFile(...a),
}))
vi.mock('@/api/settings.api', () => ({
  settingsApi: { get: (...a: unknown[]) => getSettings(...a) },
}))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })
const row = (over: Record<string, unknown> = {}) => ({
  studentId: 'st1',
  fullName: 'Rahimov Sardor',
  className: '8-A',
  classId: 'k1',
  studentStatus: 'active',
  payerName: 'Rahimova Dilnoza',
  balance: 6_600_000,
  overdue: 6_600_000,
  oldestOverduePeriod: '2026-09',
  ...over,
})
const result = (items = [row()]) => ({
  items,
  meta: { page: 1, limit: 20, total: 45, totalPages: 3 },
  totals: { count: 45, sum: 96_850_000, overdueSum: 41_300_000 },
  classes: [{ id: 'k1', name: '8-A' }],
})

/** formatSom qat'iy bo'shliq (NBSP) ishlatadi */
const nb = (s: string) => s.split(String.fromCharCode(160)).join(' ')

let wrapper: VueWrapper | null = null
async function mountView(
  url = '/finance/debtors',
  items = [row()],
  permissions = ['finance.view'],
) {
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
  debtors.mockResolvedValue(result(items))
  const empty = { template: '<div />' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/finance/debtors', name: 'finance-debtors', component: DebtorsView },
      { path: '/finance/students/:id', name: 'finance-student', component: empty },
    ],
  })
  await router.push(url)
  await router.isReady()
  wrapper = mount(DebtorsView, {
    global: { plugins: [pinia, i18n, router] },
    attachTo: document.body,
  })
  await flushPromises()
  return { w: wrapper, router }
}
const last = () => debtors.mock.calls.at(-1)![0]
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

beforeEach(() => {
  for (const m of [debtors, getSettings, downloadFile]) m.mockReset()
})
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  document.body.innerHTML = ''
})

describe('Qarzdorlar', () => {
  it('jadval, jami qator va sarlavha; boshlang`ich so`rov parametrlari', async () => {
    const { w } = await mountView()
    expect(last()).toMatchObject({ status: 'all', page: 1, limit: 20 })
    expect(last().q).toBeUndefined()
    expect(last().includeInactive).toBeUndefined()
    const t = nb(w.text())
    expect(t).toContain("Qarzdorlar: 45 o'quvchi")
    expect(nb(w.find('[data-testid="debtors-sum"]').text())).toContain('96 850 000')
    expect(nb(w.find('[data-testid="debtors-sum"]').text())).toContain('41 300 000')
    expect(nb(w.find('[data-testid="debtors-sum"]').text())).toContain('55 550 000') // 96.85 − 41.3
    expect(t).toContain('Rahimova Dilnoza')
    expect(w.find('[data-testid="debtor-status"]').text()).toBe('Kechikkan · sentabrdan')
    expect(w.find('[data-testid="debtor-link"]').attributes('href')).toBe('/finance/students/st1')
  })

  it('to`lovchi yo`q -> "—"; chiqib ketgan va joriy oy belgilari', async () => {
    const { w } = await mountView('/finance/debtors', [
      row({ payerName: null }),
      row({ studentId: 'st2', studentStatus: 'transferred' }),
      row({ studentId: 'st3', overdue: 0, oldestOverduePeriod: null }),
    ])
    const st = w.findAll('[data-testid="debtor-status"]').map((x) => x.text())
    expect(st[1]).toBe('Chiqib ketgan')
    expect(st[2]).toBe('Muddati kelmagan') // dueDay noma'lum
    expect(w.findAll('tbody tr')[0]!.text()).toContain('—')
  })

  it('qidiruv debounce bilan q ga o`tadi', async () => {
    const { w } = await mountView()
    debtors.mockClear()
    const input = w.find('[data-testid="debtors-search"]')
    await input.setValue('Ra')
    await input.setValue('Rahimov')
    expect(debtors).not.toHaveBeenCalled()
    await sleep(450)
    await flushPromises()
    expect(debtors).toHaveBeenCalledTimes(1)
    expect(last()).toMatchObject({ q: 'Rahimov', page: 1 })
  })

  it('sinf, "Faqat kechikkan", "Chiqib ketganlar ham" -> so`rov parametrlari va URL query', async () => {
    const { w, router } = await mountView()
    const sel = document.body.querySelector<HTMLSelectElement>('[data-testid="debtors-class"]')!
    sel.value = 'k1'
    sel.dispatchEvent(new Event('change'))
    await flushPromises()
    expect(last().classId).toBe('k1')

    await w.find('[data-testid="debtors-status-overdue"]').trigger('click')
    await flushPromises()
    expect(last().status).toBe('overdue')

    const cb = w.find(
      '[data-testid="debtors-inactive"] input, input[data-testid="debtors-inactive"]',
    )
    await cb.setValue(true)
    await flushPromises()
    expect(last().includeInactive).toBe(true)

    expect(router.currentRoute.value.query).toEqual({
      classId: 'k1',
      status: 'overdue',
      inactive: '1',
    })
  })

  it('URL query dan filtr tiklanadi', async () => {
    await mountView('/finance/debtors?classId=k1&status=overdue&inactive=1&q=Ali&page=2')
    expect(last()).toMatchObject({
      classId: 'k1',
      status: 'overdue',
      includeInactive: true,
      q: 'Ali',
      page: 2,
    })
  })

  it('Eslatma yuborish o`chiq, sabab title da', async () => {
    const { w } = await mountView()
    const b = w.findAll('button').find((x) => x.text() === 'Eslatma yuborish')!
    expect(b.attributes('disabled')).toBeDefined()
    expect(b.attributes('title')).toBeTruthy()
  })

  it('Excel: finance.reports bo`lsa joriy filtrlar bilan eksport manziliga chaqiradi', async () => {
    downloadFile.mockResolvedValue('qarzdorlar.xlsx')
    const { w } = await mountView(
      '/finance/debtors?classId=k1&status=overdue&inactive=1&q=Ali',
      [row()],
      ['finance.view', 'finance.reports'],
    )
    await w.find('[data-testid="debtors-excel"]').trigger('click')
    await flushPromises()
    expect(downloadFile).toHaveBeenCalledTimes(1)
    const [url, opts] = downloadFile.mock.calls[0]!
    expect(url).toBe('/finance/debtors/export')
    expect(opts.params).toEqual({
      q: 'Ali',
      classId: 'k1',
      status: 'overdue',
      includeInactive: true,
    })
    expect(opts.params.page).toBeUndefined()
    expect(opts.params.format).toBeUndefined()
  })

  it('Excel: finance.reports yo`q bo`lsa tugma yashirin', async () => {
    const { w } = await mountView()
    expect(w.find('[data-testid="debtors-excel"]').exists()).toBe(false)
    expect(w.findAll('button').some((b) => b.text() === 'Excel')).toBe(false)
  })

  it('bo`sh ro`yxat matni', async () => {
    const { w } = await mountView('/finance/debtors', [])
    expect(nb(w.text())).toContain("Bu filtr bo'yicha qarzdor yo'q")
  })
})
