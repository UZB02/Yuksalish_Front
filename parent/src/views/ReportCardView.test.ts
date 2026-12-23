import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import uzLatn from '@/locales/uz-Latn.json'
import { setToken } from '@/lib/http'
import { kids, resetKids } from '@/stores/children'
import GradesView from './GradesView.vue'
import ReportCardView from './ReportCardView.vue'

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const ok = (data: unknown) => json(200, { success: true, data })
const fail = (status: number) =>
  json(status, { success: false, error: { code: 'X', message: 'x' } })
const pdf = () =>
  new Response(new Blob(['%PDF']), { status: 200, headers: { 'Content-Type': 'application/pdf' } })

const card = (key = 'p2', over: Record<string, unknown> = {}) => ({
  school: { name: 'Yuksalish' },
  student: { fullName: 'Aliyev Sardor', className: '7-A' },
  year: { name: '2026–2027' },
  period: { key, name: key, from: '2026-11-03', to: '2026-12-27', current: key === 'p2' },
  periods: [
    { key: 'p1', name: '1' },
    { key: 'p2', name: '2' },
  ],
  homeroom: { fullName: 'Karimova D.' },
  subjects: [
    { name: 'Ona tili', count: 11, average: 4.64, final: 5 },
    { name: 'Matematika', count: 14, average: 4.36, final: 4 },
    { name: 'Ingliz tili', count: 9, average: 3.44, final: 3 },
    { name: 'Kimyo', count: 3, average: 2.33, final: 2 },
    { name: 'Tarix', count: 0, average: null, final: null },
  ],
  attendance: { days: 38, absentExcused: 2, absentUnexcused: 1, partialDays: 1, late: 3 },
  conduct: { positive: 12, negative: 2 },
  rating: { rank: 12, total: 240 },
  generatedAt: '2026-12-23T09:05:00Z',
  ...over,
})

const mountWith = (comp: object) => {
  const i18n = createI18n({
    legacy: false,
    locale: 'uz-Latn',
    messages: { 'uz-Latn': uzLatn } as Record<string, typeof uzLatn>,
  })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: ['/', '/report-card'].map((path) => ({ path, component: { template: '<div />' } })),
  })
  return mount(comp, { global: { plugins: [i18n, router] }, attachTo: document.body })
}

let routes: Record<string, (q: URLSearchParams) => Response>
const urls = () =>
  (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.map((c) => String(c[0]))
const BASE = '/parent/children/L1/report-card'

beforeEach(() => {
  setToken('t')
  resetKids()
  kids.children = ['L1', 'L2'].map((linkId) => ({
    linkId,
    fullName: 'Aliyev Sardor',
    className: '7-A',
    schoolName: 'S',
    relation: 'mother',
    hasPhoto: false,
  }))
  kids.currentId = 'L1'
  kids.loaded = true
  URL.createObjectURL = vi.fn(() => 'blob:r')
  URL.revokeObjectURL = vi.fn()
  routes = {
    [BASE]: (q) => ok(card(q.get('period') ?? 'p2')),
    [`${BASE}.pdf`]: pdf,
  }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const [path, query] = String(url)
        .replace(/^.*\/api\/v1/, '')
        .split('?')
      return routes[path] ? routes[path](new URLSearchParams(query)) : fail(404)
    }),
  )
})
afterEach(() => {
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

describe('ReportCardView', () => {
  it("o'quvchi, fanlar, baho ranglari va kartochkalar", async () => {
    const w = mountWith(ReportCardView)
    await flushPromises()
    expect(w.get('[data-testid="report-student"]').text()).toContain('Aliyev Sardor · 7-A')
    expect(w.get('[data-testid="report-student"]').text()).toContain('Sinf rahbari: Karimova D.')
    const finals = w.findAll('[data-testid="report-final"]')
    expect(finals.map((f) => f.text())).toEqual(['5', '4', '3', '2'])
    expect(finals[0].classes()).toContain('text-ok')
    expect(finals[1].classes()).toContain('bg-brand-soft')
    expect(finals[2].classes()).toContain('text-warn')
    expect(finals[3].classes()).toContain('text-bad')
    const rows = w.findAll('[data-testid="report-subjects"] tbody tr')
    expect(rows[1].text()).toContain('4,36')
    expect(rows[4].text()).toContain('—')
    expect(w.get('[data-stat="partial"]').text()).toContain('qisman (kun)')
    expect(w.get('[data-stat="negative"]').text()).toContain('−2')
    expect(w.get('[data-stat="rank"]').text()).toContain('12/240')
    w.unmount()
  })

  it("null bloklar ko'rinmaydi", async () => {
    routes[BASE] = () =>
      ok(card('p1', { homeroom: null, attendance: null, conduct: null, rating: null }))
    const w = mountWith(ReportCardView)
    await flushPromises()
    expect(w.find('[data-testid="report-stats"]').exists()).toBe(false)
    expect(w.text()).not.toContain('Sinf rahbari')
    expect(w.find('[data-testid="report-current"]').exists()).toBe(false)
    w.unmount()
  })

  it("chorak almashtirish so'rov yuboradi; joriy chorak ogohlantirishi", async () => {
    const w = mountWith(ReportCardView)
    await flushPromises()
    expect(urls()[0].endsWith(BASE)).toBe(true)
    expect(w.get('[data-testid="report-current"]').text()).toBe(
      'Chorak hali tugamagan — 23.12.2026 holati',
    )
    await w.get('[data-period="p1"]').trigger('click')
    await flushPromises()
    expect(urls().some((u) => u.endsWith(`${BASE}?period=p1`))).toBe(true)
    expect(w.get('[data-period="p1"]').attributes('aria-pressed')).toBe('true')
    expect(w.find('[data-testid="report-current"]').exists()).toBe(false)
    routes['/parent/children/L2/report-card'] = () => ok(card())
    kids.currentId = 'L2'
    await flushPromises()
    const l2 = urls().filter((u) => u.includes('/L2/report-card'))
    expect(l2).toHaveLength(1)
    expect(l2[0]).not.toContain('period=')
    w.unmount()
  })

  it('PDF tugmasi period va lang bilan, Authorization bilan yuklaydi', async () => {
    const w = mountWith(ReportCardView)
    await flushPromises()
    await w.get('[data-testid="report-pdf"]').trigger('click')
    expect(w.get('[data-testid="report-pdf"]').attributes('disabled')).toBeDefined()
    await flushPromises()
    const call = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.find((c) =>
      String(c[0]).includes('report-card.pdf'),
    )!
    expect(String(call[0])).toContain('report-card.pdf?period=p2&lang=uz-Latn')
    expect(JSON.stringify(call[1])).toContain('Bearer t')
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1)
    expect(w.find('[data-testid="report-pdf-error"]').exists()).toBe(false)
    w.unmount()
  })

  it('PDF 429: limit xabari', async () => {
    routes[`${BASE}.pdf`] = () => fail(429)
    const w = mountWith(ReportCardView)
    await flushPromises()
    await w.get('[data-testid="report-pdf"]').trigger('click')
    await flushPromises()
    expect(w.get('[data-testid="report-pdf-error"]').text()).toBe(uzLatn.err.rateLimited)
    w.unmount()
  })

  it("404: bo'lim o'chiq xabari", async () => {
    routes[BASE] = () => fail(404)
    const w = mountWith(ReportCardView)
    await flushPromises()
    expect(w.text()).toContain('yoqilmagan')
    w.unmount()
  })
})

describe('Baholar sahifasidagi Tabel tugmasi', () => {
  it("faqat summary.reportCard true bo'lsa", async () => {
    const summary = (reportCard?: boolean) =>
      ({ child: kids.children[0], date: '2026-12-23', reportCard }) as never
    const w = mountWith(GradesView)
    await flushPromises()
    const btn = () => w.find('[data-testid="grades-report-card"]')
    expect(btn().exists()).toBe(false)
    kids.summary = summary(false)
    await flushPromises()
    expect(btn().exists()).toBe(false)
    kids.summary = summary(true)
    await flushPromises()
    expect(btn().attributes('href')).toBe('/report-card')
    w.unmount()
  })
})
