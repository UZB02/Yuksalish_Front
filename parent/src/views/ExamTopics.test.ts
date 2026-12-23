import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import uzLatn from '@/locales/uz-Latn.json'
import { setToken } from '@/lib/http'
import { kids, resetKids } from '@/stores/children'
import ExamsView from './ExamsView.vue'
import ExamView from './ExamView.vue'

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const ok = (data: unknown) => json(200, { success: true, data })
const fail = (status: number) =>
  json(status, { success: false, error: { code: 'X', message: 'x' } })

const exam = {
  attemptId: 'a1',
  title: 'Nazorat',
  type: 'test',
  date: '2026-12-19',
  resultStatus: 'available',
  earned: 34,
  max: 50,
  percent: 68,
}
const topic = (name: string, correct: number, total: number, percent: number | null) => ({
  name,
  correct,
  total,
  percent,
})
const subjects = [
  { id: 's1', name: 'Matematika' },
  { id: 's2', name: 'Ona tili' },
]
const summary = (name: string, weak = true) => ({
  subjects,
  topics: [{ ...topic(name, 5, 14, weak ? 35.7 : 90), weak, exams: 3 }],
})

async function mountView(component: object, routes: (url: string) => Response) {
  const fetchMock = vi.fn(async (url: string) => routes(url))
  vi.stubGlobal('fetch', fetchMock)
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:attemptId?', component: { render: () => null } }],
  })
  router.push('/a1')
  await router.isReady()
  const w = mount(component, {
    global: {
      plugins: [
        router,
        createI18n({ legacy: false, locale: 'uz-Latn', messages: { 'uz-Latn': uzLatn } }),
      ],
    },
  })
  await flushPromises()
  const urls = () => fetchMock.mock.calls.map((c) => String(c[0]))
  return { w, urls }
}

beforeEach(() => {
  resetKids()
  setToken('t')
  kids.currentId = 'L1'
})
afterEach(() => vi.unstubAllGlobals())

describe('ExamView: mavzular', () => {
  const view = (topics?: unknown) => mountView(ExamView, () => ok({ ...exam, topics }))

  it("rang chegaralari, E'tibor belgisi va foizsiz mavzu", async () => {
    const { w } = await view([
      topic('A', 2, 6, 33.3),
      topic('B', 3, 5, 60),
      topic('C', 7, 9, 79.9),
      topic('D', 4, 5, 80),
      topic('<b>E</b>', 1, 1, null),
    ])
    const rows = w.findAll('[data-testid="topic"]')
    expect(rows).toHaveLength(5)
    const bar = (i: number) => rows[i].find('[aria-hidden="true"] > div')
    expect(bar(0).classes()).toContain('bg-bad')
    expect(bar(1).classes()).toContain('bg-warn')
    expect(bar(2).classes()).toContain('bg-warn')
    expect(bar(3).classes()).toContain('bg-ok')
    expect(bar(4).exists()).toBe(false)
    expect(rows[0].text()).toContain("E'tibor")
    expect(rows[0].text()).toContain('33,3%')
    expect(rows[1].text()).not.toContain("E'tibor")
    expect(rows[4].text()).toContain('<b>E</b>')
    expect(rows[4].text()).toContain('Savol kam — foiz hisoblanmaydi')
  })

  it.each([
    ["maydon yo'q", undefined],
    ["bo'sh ro'yxat", []],
  ])("%s: blok ko'rinmaydi", async (_n, topics) => {
    const { w } = await view(topics)
    expect(w.text()).toContain('Nazorat')
    expect(w.find('[data-testid="exam-topics"]').exists()).toBe(false)
  })
})

describe('ExamsView: sust mavzular', () => {
  const view = (topics: (url: string) => Response) =>
    mountView(ExamsView, (url) =>
      url.includes('/exam-topics') ? topics(url) : ok({ items: [exam] }),
    )

  it('birinchi fan tanlanadi, chip bosilsa shu fan so`raladi', async () => {
    const { w, urls } = await view((url) =>
      ok(summary(url.includes('subjectId=s2') ? 'Imlo' : 'Kasrlar')),
    )
    const card = () => w.get('[data-testid="weak-topics"]')
    expect(urls().some((u) => u.endsWith('/children/L1/exam-topics?subjectId=s1'))).toBe(true)
    expect(card().text()).toContain('Kasrlar')
    expect(card().text()).toContain('3 ta imtihonda')
    const chips = card().findAll('button')
    expect(chips[0].attributes('aria-pressed')).toBe('true')
    await chips[1].trigger('click')
    await flushPromises()
    expect(urls().at(-1)).toContain('/exam-topics?subjectId=s2')
    expect(card().text()).toContain('Imlo')
  })

  it("sust mavzu bo'lmasa maqtov matni", async () => {
    const { w } = await view(() => ok(summary('Kasrlar', false)))
    const card = w.get('[data-testid="weak-topics"]')
    expect(card.text()).toContain('Barcha mavzular 60% dan yuqori')
    expect(card.find('[data-testid="topic"]').exists()).toBe(false)
  })

  it.each([
    ['404', () => fail(404)],
    ["fanlar bo'sh", () => ok({ subjects: [], topics: [] })],
  ])("%s: karta yo'q, ro'yxat ishlaydi", async (_n, res) => {
    const { w } = await view(res)
    expect(w.find('[data-testid="weak-topics"]').exists()).toBe(false)
    expect(w.find('[role="alert"]').exists()).toBe(false)
    expect(w.text()).toContain('Nazorat')
  })

  it('server xatosida qayta urinish', async () => {
    let n = 0
    const { w } = await view(() => (n++ ? ok(summary('Kasrlar')) : fail(500)))
    await w.get('[data-testid="weak-topics"] [role="alert"] button').trigger('click')
    await flushPromises()
    expect(w.get('[data-testid="weak-topics"]').text()).toContain('Kasrlar')
  })
})
