import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import uzLatn from '@/locales/uz-Latn.json'
import { setToken } from '@/lib/http'
import { fmtSum } from '@/lib/money'
import { kids, resetKids } from '@/stores/children'
import FinanceView from './FinanceView.vue'
import HomeView from './HomeView.vue'
import MenuView from './MenuView.vue'

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const ok = (data: unknown) => json(200, { success: true, data })
// Haqiqiy API shakli: meta `data` dan tashqarida (yuqori darajada)
const okPage = (data: unknown, meta: unknown) => json(200, { success: true, data, meta })
const notFound = () => json(404, { success: false, error: { code: 'NOT_FOUND', message: 'x' } })

const NB = '\u00a0'
const fin = {
  balance: 3150000,
  asOf: '2026-12-08',
  contract: { number: '2026-041', status: 'active', startPeriod: '2026-09', endPeriod: '2027-05' },
  monthly: { gross: 3150000, net: 2520000 },
  discounts: [{ percent: 20, kind: 'sibling', fromPeriod: '2026-09', toPeriod: '2027-05' }],
  months: [
    {
      period: '2026-09',
      gross: 3150000,
      discount: 630000,
      due: 2520000,
      paid: 2520000,
      status: 'paid',
      dueDate: '2026-09-10',
    },
    {
      period: '2026-11',
      gross: 3150000,
      discount: 630000,
      due: 2520000,
      paid: 1890000,
      status: 'partial',
      dueDate: '2026-11-10',
    },
    {
      period: '2026-12',
      gross: 3150000,
      discount: 630000,
      due: 2520000,
      paid: 0,
      status: 'debt',
      dueDate: '2026-12-10',
    },
    {
      period: '2027-01',
      gross: null,
      discount: null,
      due: 0,
      paid: 0,
      status: 'future',
      dueDate: '2027-01-10',
    },
  ],
  opening: { due: 500000, paid: 0 },
  advance: 0,
  overdue: 0,
  next: { period: '2026-12', amount: 2520000, dueDate: '2026-12-10' },
}
const payItems = [
  {
    id: 'p1',
    kind: 'payment',
    amount: 1890000,
    date: '2026-11-02T08:00:00Z',
    method: 'cash',
    receiptNo: 'K-114',
    reversed: false,
    hasReceipt: true,
  },
  {
    id: 'p2',
    kind: 'payment',
    amount: 500000,
    date: '2026-10-28T08:00:00Z',
    method: 'card_terminal',
    receiptNo: null,
    reversed: true,
    hasReceipt: false,
  },
  {
    id: 'p3',
    kind: 'refund',
    amount: 100000,
    date: '2026-10-20T08:00:00Z',
    method: 'bank',
    receiptNo: null,
    reversed: false,
    hasReceipt: false,
  },
]

function plugins() {
  const i18n = createI18n({
    legacy: false,
    locale: 'uz-Latn',
    messages: { 'uz-Latn': uzLatn } as Record<string, typeof uzLatn>,
  })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      '/',
      '/finance',
      '/attendance',
      '/grades',
      '/rating',
      '/timetable',
      '/profile',
      '/add-child',
      '/install',
      '/exams',
      '/conduct',
      '/homeroom',
    ].map((path) => ({
      path,
      component: { template: '<div />' },
    })),
  })
  return { i18n, router }
}
const mountWith = (comp: object) => {
  const { i18n, router } = plugins()
  return mount(comp, { global: { plugins: [i18n, router] }, attachTo: document.body })
}

let routes: Record<string, () => Response>
beforeEach(() => {
  setToken('t')
  resetKids()
  kids.children = [
    {
      linkId: 'L1',
      fullName: 'Madina A',
      className: '5-A',
      schoolName: 'S',
      relation: 'mother',
      hasPhoto: false,
    },
    {
      linkId: 'L2',
      fullName: 'Sanjar A',
      className: '9-B',
      schoolName: 'S',
      relation: 'mother',
      hasPhoto: false,
    },
  ]
  kids.currentId = 'L1'
  kids.loaded = true
  routes = {
    '/parent/children/L1/finance': () => ok(fin),
    '/parent/children/L1/finance/payments': () =>
      okPage({ items: payItems }, { page: 1, limit: 20, total: 3, totalPages: 1 }),
  }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const path = String(url)
        .replace(/^.*\/api\/v1/, '')
        .split('?')[0]
      return routes[path] ? routes[path]() : notFound()
    }),
  )
})
afterEach(() => {
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

describe('FinanceView', () => {
  it("qoldiq, chegirma sababi (tarjima), muddat va keyingi to'lov ko'rinadi", async () => {
    const w = mountWith(FinanceView)
    await flushPromises()
    expect(w.get('[data-testid="fin-balance"]').text()).toContain('3\u00a0150\u00a0000')
    const d = w.get('[data-testid="fin-discounts"]').text()
    expect(d).toContain('Chegirma: 20% · sababi: Aka-uka / opa-singil')
    expect(d).toContain('Sentabr – May')
    expect(w.get('[data-testid="fin-next"]').text()).toContain(
      `Dekabr · 2${NB}520${NB}000${NB}so'm`,
    )
    expect(w.get('[data-testid="fin-opening"]').text()).toContain(`500${NB}000${NB}so'm`)
    w.unmount()
  })

  it('oylar katagi status bilan chiqadi va bosilganda tafsilot ochiladi', async () => {
    const w = mountWith(FinanceView)
    await flushPromises()
    const cells = w.findAll('[data-testid="fin-months"] li > *')
    expect(cells.map((c) => c.attributes('data-status'))).toEqual([
      'paid',
      'partial',
      'debt',
      'future',
    ])
    expect(cells[1].text()).toContain(`630${NB}000`)
    await cells[1].trigger('click')
    const sheet = document.body.querySelector('[data-testid="fin-sheet"]')!.textContent!
    expect(sheet).toContain(fmtSum(3150000, (k) => (k === 'finance.sum' ? "so'm" : k)))
    expect(sheet).toContain(`−630${NB}000`)
    expect(sheet).toContain(`1${NB}890${NB}000`)
    expect(sheet).toContain('Qolgan')
    w.unmount()
  })

  it("to'lovlar: bekor qilingan chiziladi, PDF faqat hasReceipt, refund belgisi", async () => {
    const w = mountWith(FinanceView)
    await flushPromises()
    await w.get('[data-testid="fin-tab-payments"]').trigger('click')
    await flushPromises()
    const rows = w.findAll('[data-testid="fin-payments"] li')
    expect(rows).toHaveLength(3)
    expect(rows[0].text()).toContain('Naqd')
    expect(rows[0].text()).toContain('K-114')
    expect(rows[1].attributes('data-reversed')).toBe('true')
    expect(rows[1].text()).toContain('bekor qilingan')
    // Regressiya: meta yuqori darajada keladi — muvaffaqiyatli yuklashda xato xabari chiqmasin
    expect(w.find('[role="alert"]').exists()).toBe(false)
    expect(rows[1].find('.line-through').exists()).toBe(true)
    expect(w.findAll('[data-testid="fin-pdf"]')).toHaveLength(1)
    expect(rows[0].find('[data-testid="fin-pdf"]').exists()).toBe(true)
    expect(rows[2].find('[data-testid="fin-refund"]').text()).toBe('Qaytarildi')
    expect(w.find('[data-testid="fin-more"]').exists()).toBe(false)
    w.unmount()
  })

  it('PDF tugmasi blob yuklaydi (Authorization bilan)', async () => {
    const created = vi.fn(() => 'blob:x')
    URL.createObjectURL = created
    URL.revokeObjectURL = vi.fn()
    routes['/parent/children/L1/finance/receipts/p1'] = () =>
      new Response(new Blob(['%PDF']), {
        status: 200,
        headers: { 'Content-Type': 'application/pdf' },
      })
    const w = mountWith(FinanceView)
    await flushPromises()
    await w.get('[data-testid="fin-tab-payments"]').trigger('click')
    await flushPromises()
    await w.get('[data-testid="fin-pdf"]').trigger('click')
    await flushPromises()
    expect(created).toHaveBeenCalledTimes(1)
    const call = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.find((c) =>
      String(c[0]).includes('/receipts/p1'),
    )!
    expect(JSON.stringify(call[1])).toContain('Bearer t')
    w.unmount()
  })

  it('Shartnoma PDF tugmasi blob yuklaydi (Authorization bilan)', async () => {
    const created = vi.fn(() => 'blob:c')
    URL.createObjectURL = created
    URL.revokeObjectURL = vi.fn()
    routes['/parent/children/L1/finance/contract.pdf'] = () =>
      new Response(new Blob(['%PDF']), {
        status: 200,
        headers: { 'Content-Type': 'application/pdf' },
      })
    const w = mountWith(FinanceView)
    await flushPromises()
    await w.get('[data-testid="fin-contract-btn"]').trigger('click')
    await flushPromises()
    expect(created).toHaveBeenCalledTimes(1)
    const call = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.find((c) =>
      String(c[0]).includes('/finance/contract.pdf'),
    )!
    expect(JSON.stringify(call[1])).toContain('Bearer t')
    expect(w.find('[data-testid="fin-contract-msg"]').exists()).toBe(false)
    w.unmount()
  })

  it("Shartnoma PDF 404: 'hali tuzilmagan' xabari", async () => {
    routes['/parent/children/L1/finance/contract.pdf'] = () => notFound()
    const w = mountWith(FinanceView)
    await flushPromises()
    await w.get('[data-testid="fin-contract-btn"]').trigger('click')
    await flushPromises()
    expect(w.get('[data-testid="fin-contract-msg"]').text()).toBe('Shartnoma hali tuzilmagan')
    w.unmount()
  })

  it("Shartnoma PDF: shartnoma bo'lmasa tugma yo'q", async () => {
    routes['/parent/children/L1/finance'] = () => ok({ ...fin, contract: null })
    const w = mountWith(FinanceView)
    await flushPromises()
    expect(w.find('[data-testid="fin-contract-btn"]').exists()).toBe(false)
    w.unmount()
  })

  it("'Yana yuklash' keyingi sahifani qo'shadi", async () => {
    let n = 0
    routes['/parent/children/L1/finance/payments'] = () => {
      n++
      return okPage(
        { items: n === 1 ? payItems.slice(0, 2) : payItems.slice(2) },
        { page: n, limit: 20, total: 3, totalPages: 2 },
      )
    }
    const w = mountWith(FinanceView)
    await flushPromises()
    await w.get('[data-testid="fin-tab-payments"]').trigger('click')
    await flushPromises()
    expect(w.findAll('[data-testid="fin-payments"] li')).toHaveLength(2)
    await w.get('[data-testid="fin-more"]').trigger('click')
    await flushPromises()
    expect(w.findAll('[data-testid="fin-payments"] li')).toHaveLength(3)
    expect(w.find('[data-testid="fin-more"]').exists()).toBe(false)
    w.unmount()
  })

  it("404 bo'lsa bo'lim o'chadi va menyuda ko'rinmaydi", async () => {
    routes['/parent/children/L1/finance'] = notFound
    const w = mountWith(FinanceView)
    await flushPromises()
    expect(kids.sections.finance).toBe(false)
    expect(w.text()).toContain('yoqilmagan')
    w.unmount()
  })

  it('farzand almashganda qayta yuklanadi', async () => {
    routes['/parent/children/L2/finance'] = () =>
      ok({ ...fin, balance: -700000, discounts: [], next: null })
    const w = mountWith(FinanceView)
    await flushPromises()
    kids.currentId = 'L2'
    await flushPromises()
    const t = w.get('[data-testid="fin-balance"]').text()
    expect(t).toContain('Avans')
    expect(t).toContain(`+ 700${NB}000`)
    w.unmount()
  })
})

describe('Bosh sahifa moliya kartasi va menyu', () => {
  beforeEach(() => {
    // HomeView ochilganda summary ni qayta yuklaydi: hozirgi qiymatni qaytaramiz
    routes['/parent/children/L1/summary'] = () => ok(kids.summary)
  })
  const summary = (finance?: unknown) => ({
    child: kids.children[0],
    date: '2026-12-08',
    ...(finance === undefined ? {} : { finance }),
  })

  it("qarz kartasi: summa, muddat va 'Batafsil'", async () => {
    kids.summary = summary({
      balance: 3150000,
      overdue: 0,
      next: { period: '2026-12', amount: 2520000, dueDate: '2026-12-10' },
    }) as never
    const w = mountWith(HomeView)
    await flushPromises()
    const c = w.get('[data-testid="home-finance"]')
    expect(c.text()).toContain('Qarz')
    expect(w.get('[data-testid="home-finance-amount"]').text()).toBe(`3${NB}150${NB}000${NB}so'm`)
    expect(w.get('[data-testid="home-finance-due"]').text()).toBe(
      "Dekabr to'lovi muddati: 10 dekabr (2 kun qoldi)",
    )
    expect(c.text()).toContain('Batafsil')
    expect(c.attributes('href')).toBe('/finance')
    w.unmount()
  })

  it("avans '+' bilan, muddati o'tgan bo'lsa ogohlantirish, 0 bo'lsa 'Qarz yo'q'", async () => {
    kids.summary = summary({ balance: -700000, overdue: 0, next: null }) as never
    const w = mountWith(HomeView)
    await flushPromises()
    expect(w.get('[data-testid="home-finance-amount"]').text()).toBe(`+ 700${NB}000${NB}so'm`)
    expect(w.get('[data-testid="home-finance"]').text()).toContain('Avans')

    kids.summary = summary({ balance: 900000, overdue: 400000, next: null }) as never
    await flushPromises()
    expect(w.get('[data-testid="home-finance-due"]').text()).toBe(
      `Muddati o'tgan: 400${NB}000${NB}so'm`,
    )

    kids.summary = summary({ balance: 0, overdue: 0, next: null }) as never
    await flushPromises()
    expect(w.get('[data-testid="home-finance"]').text()).toContain("Qarz yo'q")
    expect(w.find('[data-testid="home-finance-amount"]').exists()).toBe(false)
    w.unmount()
  })

  it("summary.finance yo'q yoki null bo'lsa karta chiqmaydi", async () => {
    kids.summary = summary() as never
    const w = mountWith(HomeView)
    await flushPromises()
    expect(w.find('[data-testid="home-finance"]').exists()).toBe(false)
    kids.summary = summary(null) as never
    await flushPromises()
    expect(w.find('[data-testid="home-finance"]').exists()).toBe(false)
    w.unmount()
  })

  it("menyuda 'To'lovlar' faqat moliya ko'ringanda chiqadi", async () => {
    const w = mountWith(MenuView)
    await flushPromises()
    kids.sections = {}
    await flushPromises()
    expect(w.text()).not.toContain("To'lovlar")
    kids.sections.finance = true
    await flushPromises()
    expect(w.text()).toContain("To'lovlar")
    kids.sections.finance = false
    await flushPromises()
    expect(w.text()).not.toContain("To'lovlar")
    w.unmount()
  })
})
