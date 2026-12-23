import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import uzLatn from '@/locales/uz-Latn.json'
import { setToken } from '@/lib/http'
import type { Summary, Survey } from '@/lib/types'
import { applySummary, kids, resetKids } from '@/stores/children'
import HomeView from './HomeView.vue'
import MenuView from './MenuView.vue'
import SurveyView from './SurveyView.vue'
import SurveysView from './SurveysView.vue'

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const ok = (data: unknown, status = 200) => json(status, { success: true, data })
const fail = (status: number) =>
  json(status, { success: false, error: { code: 'X', message: 'x' } })

const child = (linkId: string, fullName: string, answered = false) => ({
  linkId,
  fullName,
  className: '5-A',
  answered,
})
const survey = (over: Partial<Survey> = {}): Survey => ({
  id: 's1',
  title: 'Oshxona sifati',
  description: '',
  anonymous: true,
  perChild: false,
  schoolName: 'M',
  closesAt: '2026-12-30T18:59:59.000Z',
  publishedAt: '2026-12-23T05:00:00.000Z',
  state: 'active',
  answered: false,
  children: [child('l1', 'Ali')],
  questionCount: 4,
  questions: [
    { id: 'q1', type: 'single', text: 'Ovqatlanadimi?', options: ['Ha', "Yo'q"], required: true },
    {
      id: 'q2',
      type: 'multi',
      text: 'Nima yoqadi?',
      options: ['Sho`rva', 'Salat'],
      required: false,
    },
    { id: 'q3', type: 'scale5', text: 'Baholang', options: [], required: true },
    { id: 'q4', type: 'text', text: 'Taklif', options: [], required: false },
  ],
  ...over,
})

const i18n = () =>
  createI18n({
    legacy: false,
    locale: 'uz-Latn',
    messages: { 'uz-Latn': uzLatn },
    missingWarn: false,
    fallbackWarn: false,
  })

async function mountAt(component: object, path: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/surveys/:id', component: SurveyView },
      { path: '/:p(.*)*', component: { template: '<div />' } },
    ],
  })
  await router.push(path)
  await router.isReady()
  const w = mount(component, {
    global: {
      plugins: [router, i18n()],
      stubs: { PageHead: { props: ['title'], template: '<h1>{{ title }}</h1>' } },
    },
    attachTo: document.body,
  })
  await flushPromises()
  return w
}

const posts: unknown[] = []
/** GET javoblari ketma-ket; POST uchun `post` */
function serve(gets: Survey[], post: () => Response = () => ok({ answered: true }, 201)) {
  let i = 0
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        posts.push(JSON.parse(String(init.body)))
        return post()
      }
      if (String(url).includes('/parent/surveys/')) return ok(gets[Math.min(i++, gets.length - 1)])
      return fail(404)
    }),
  )
}

beforeEach(() => {
  resetKids()
  setToken('t')
  posts.length = 0
})
afterEach(() => {
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

describe("So'rovnoma formasi", () => {
  it("majburiy savollar klientda tekshiriladi, so'rov ketmaydi", async () => {
    serve([survey()])
    const w = await mountAt(SurveyView, '/surveys/s1')
    expect(w.find('[data-testid="survey-notice"]').text()).toContain("o'zgartirib bo'lmaydi")
    expect(w.find('[data-testid="survey-notice"]').text()).toContain('Anonim')
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(posts).toHaveLength(0)
    expect(w.find('[data-testid="survey-q-q1"]').text()).toContain('Bu savolga javob bering.')
    expect(w.find('[data-testid="survey-q-q2"]').text()).not.toContain('Bu savolga')
  })

  it('har tur javobi yuboriladi va "Rahmat" holati chiqadi', async () => {
    serve([survey()])
    const w = await mountAt(SurveyView, '/surveys/s1')
    const q = (id: string) => w.find(`[data-testid="survey-q-${id}"]`)
    await q('q1').findAll('input')[1]!.trigger('change')
    await q('q1').findAll('input')[0]!.trigger('change')
    await q('q2').findAll('input')[1]!.trigger('change')
    await q('q2').findAll('input')[0]!.trigger('change')
    await q('q3').findAll('input')[3]!.trigger('change')
    await q('q4').find('textarea').setValue('  Salat ko`p bo`lsin ')
    expect(w.find('[data-testid="survey-counter"]').text()).toContain('/ 1000')
    expect(q('q4').find('textarea').attributes('maxlength')).toBe('1000')
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(posts[0]).toEqual({
      answers: [
        { qid: 'q1', choice: [0] },
        { qid: 'q2', choice: [0, 1] },
        { qid: 'q3', scale: 4 },
        { qid: 'q4', text: 'Salat ko`p bo`lsin' },
      ],
    })
    expect(w.find('[data-testid="survey-thanks"]').exists()).toBe(true)
    expect(w.find('form').exists()).toBe(false)
  })

  it('perChild: javob berilmagan farzand tanlanadi, linkId yuboriladi, keyingisiga o`tiladi', async () => {
    const s = survey({
      perChild: true,
      children: [child('l1', 'Ali', true), child('l2', 'Vali'), child('l3', 'Soli')],
      questions: [{ id: 'q1', type: 'scale5', text: 'B', options: [], required: true }],
    })
    serve([s])
    const w = await mountAt(SurveyView, '/surveys/s1')
    expect(w.find('[data-testid="survey-child-l2"]').attributes('aria-pressed')).toBe('true')
    await w.findAll('input[type="radio"]')[4]!.trigger('change')
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(posts[0]).toEqual({ linkId: 'l2', answers: [{ qid: 'q1', scale: 5 }] })
    await w.find('[data-testid="survey-next-child"]').trigger('click')
    expect(w.find('[data-testid="survey-child-l3"]').attributes('aria-pressed')).toBe('true')
    expect(w.find('form').exists()).toBe(true)
    await w.find('[data-testid="survey-child-l1"]').trigger('click')
    expect(w.find('[data-testid="survey-answered"]').exists()).toBe(true)
    expect(w.find('form').exists()).toBe(false)
  })

  it('409: xabar chiqadi, holat qayta olinadi va forma yopiladi', async () => {
    serve([survey(), survey({ answered: true, children: [child('l1', 'Ali', true)] })], () =>
      fail(409),
    )
    const w = await mountAt(SurveyView, '/surveys/s1')
    await w.find('[data-testid="survey-q-q1"] input').trigger('change')
    await w.findAll('[data-testid="survey-q-q3"] input')[0]!.trigger('change')
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(w.text()).toContain('allaqachon javob bergansiz')
    expect(w.find('form').exists()).toBe(false)
  })

  it("tugagan so'rovnomada forma yo'q", async () => {
    serve([survey({ state: 'ended' })])
    const w = await mountAt(SurveyView, '/surveys/s1')
    expect(w.find('[data-testid="survey-ended"]').exists()).toBe(true)
    expect(w.find('form').exists()).toBe(false)
  })
})

describe("So'rovnomalar ro'yxati", () => {
  it('Yangi / Yuborilgan / Tugagan belgilari', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        json(200, {
          success: true,
          data: [
            survey({ id: 'a' }),
            survey({ id: 'b', answered: true }),
            survey({ id: 'c', state: 'ended' }),
          ],
          meta: { page: 1, limit: 20, total: 3, totalPages: 1 },
        }),
      ),
    )
    const w = await mountAt(SurveysView, '/surveys')
    expect(w.findAll('[data-testid="survey-tag"]').map((x) => x.text())).toEqual([
      'Yangi',
      '✓ Yuborilgan',
      'Tugagan',
    ])
    expect(w.find('[data-testid="survey-item-a"]').text()).toContain('Muddat: 30 dekabr')
    expect(w.find('[data-testid="survey-item-a"]').attributes('href')).toBe('/surveys/a')
  })
})

describe('Menyu va bosh sahifa: faqat summary surveys:true', () => {
  const summary = (over: Partial<Summary>): Summary =>
    ({ child: {}, date: '2026-12-23', ...over }) as Summary
  const open = async (component: object, s: Summary) => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => (String(url).includes('summary') ? ok(s) : fail(404))),
    )
    kids.currentId = 'l1'
    kids.summary = s
    applySummary(s)
    return mountAt(component, '/')
  }

  it("surveys kaliti yo'q: menyu qatori ham, karta ham yo'q", async () => {
    const menu = await open(MenuView, summary({}))
    expect(menu.find('[data-testid="menu-surveys"]').exists()).toBe(false)
    const home = await open(HomeView, summary({}))
    expect(home.find('[data-testid="home-surveys"]').exists()).toBe(false)
  })

  it('surveys:true va pending>0: menyu va karta', async () => {
    const s = summary({ surveys: true, surveysPending: 2 })
    const menu = await open(MenuView, s)
    expect(menu.find('[data-testid="menu-surveys"]').exists()).toBe(true)
    const home = await open(HomeView, s)
    expect(home.find('[data-testid="home-surveys"]').text()).toContain("2 ta yangi so'rovnoma")
  })

  it("pending 0: menyu bor, karta yo'q", async () => {
    const s = summary({ surveys: true, surveysPending: 0 })
    const menu = await open(MenuView, s)
    expect(menu.find('[data-testid="menu-surveys"]').exists()).toBe(true)
    const home = await open(HomeView, s)
    expect(home.find('[data-testid="home-surveys"]').exists()).toBe(false)
  })
})
