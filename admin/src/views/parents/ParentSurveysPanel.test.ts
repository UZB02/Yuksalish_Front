import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import uz from '@/locales/uz.json'
import { ApiError } from '@/api/errors'
import { parentSurveysApi } from '@/api/parentSurveys.api'
import type { Survey, SurveyResults } from '@/api/types'
import { __resetBodyLock } from '@/composables/useBodyLock'
import { useConfirm } from '@/composables/useConfirm'
import { useToast } from '@/composables/useToast'
import ParentSurveysPanel from './ParentSurveysPanel.vue'

vi.mock('@/api/parentSurveys.api', () => ({
  parentSurveysApi: {
    list: vi.fn(),
    get: vi.fn(),
    publish: vi.fn(),
    close: vi.fn(),
    remind: vi.fn(),
    remove: vi.fn(),
    results: vi.fn(),
    excel: vi.fn(),
  },
}))
vi.mock('@/components/parents/SurveyFormModal.vue', () => ({
  default: { props: ['open', 'survey'], template: '<div data-testid="form" :data-open="open" />' },
}))
vi.mock('@/composables/useToast', () => {
  const toast = { success: vi.fn(), error: vi.fn() }
  return { useToast: () => toast }
})

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })
const survey = (over: Partial<Survey> = {}): Survey => ({
  id: 's1',
  title: 'Oshxona sifati',
  description: '',
  audience: { type: 'school', classes: [], studentIds: [] },
  anonymous: true,
  perChild: false,
  questions: [],
  status: 'draft',
  accepting: false,
  opensAt: null,
  closesAt: null,
  publishedAt: null,
  closedAt: null,
  reminderSentAt: null,
  createdAt: '2026-12-23T05:00:00Z',
  authorName: 'A',
  responseCount: 214,
  ...over,
})
const results: SurveyResults = {
  surveyId: 's1',
  title: 'Oshxona sifati',
  anonymous: true,
  perChild: false,
  status: 'open',
  total: 214,
  eligible: 548,
  minClassResponses: 5,
  questions: [
    {
      id: 'q1',
      type: 'single',
      text: 'Ovqatlanadimi?',
      answered: 214,
      options: [
        { label: 'Har kuni', count: 133, percent: 62.1 },
        { label: "Yo'q", count: 81, percent: 37.9 },
      ],
    },
    {
      id: 'q2',
      type: 'scale5',
      text: 'Baholang',
      answered: 10,
      average: 3.8,
      distribution: [1, 2, 3, 4, 5].map((value) => ({ value, count: 2, percent: 20 })),
    },
    {
      id: 'q3',
      type: 'text',
      text: 'Taklif',
      answered: 5,
      texts: ['a', 'b', 'c', 'd', 'e'].map((text) => ({ text })),
    },
  ],
  classes: [
    {
      classId: 'c1',
      name: '5-A',
      hidden: false,
      count: 18,
      questions: [{ id: 'q2', type: 'scale5', text: 'Baholang', answered: 18, average: 4.1 }],
    },
    { classId: 'c2', name: '7-A', hidden: true },
  ],
}

async function mountPanel(items: Survey[] = [survey()]) {
  vi.mocked(parentSurveysApi.list).mockResolvedValue({
    items,
    meta: { page: 1, limit: 20, total: items.length, totalPages: 1 },
  })
  const w = mount(ParentSurveysPanel, { global: { plugins: [i18n] }, attachTo: document.body })
  await flushPromises()
  return w
}
async function menu(key: string) {
  ;(document.body.querySelector('[data-testid="survey-menu"]') as HTMLElement).click()
  await flushPromises()
  const label = (uz.parents.surveys.actions as Record<string, string>)[key]
  const item = [...document.body.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(
    (x) => x.textContent?.trim() === label,
  )!
  item.click()
  await flushPromises()
}
const settle = async (v: boolean) => {
  useConfirm().settle(v)
  await flushPromises()
}

beforeEach(() => setActivePinia(createPinia()))
afterEach(() => {
  document.body.innerHTML = ''
  __resetBodyLock()
  useConfirm().settle(false)
  vi.clearAllMocks()
})

describe('ParentSurveysPanel', () => {
  it("ro'yxat: holat va javoblar soni", async () => {
    const w = await mountPanel()
    expect(w.find('[data-testid="survey-status"]').text()).toBe('Qoralama')
    expect(w.find('[data-testid="survey-responses"]').text()).toBe('214')
    expect(w.text()).toContain('Butun maktab')
  })

  it('nashr tasdiqsiz bajarilmaydi, tasdiqdan keyin bajariladi', async () => {
    vi.mocked(parentSurveysApi.publish).mockResolvedValue({
      ...survey({ status: 'open' }),
      recipients: 10,
      notified: 8,
    })
    await mountPanel()
    await menu('publish')
    expect(useConfirm().state.open).toBe(true)
    await settle(false)
    expect(parentSurveysApi.publish).not.toHaveBeenCalled()
    await menu('publish')
    await settle(true)
    expect(parentSurveysApi.publish).toHaveBeenCalledWith('s1')
    expect(useToast().success).toHaveBeenCalledWith(expect.stringContaining('10 ta ota-ona'))
  })

  it('429 va 409: serverning aniq xabari', async () => {
    vi.mocked(parentSurveysApi.publish).mockRejectedValue(
      new ApiError('RATE_LIMITED', "Bir kunda ko'pi bilan 5 ta so'rovnoma nashr qilinadi", 429),
    )
    await mountPanel()
    await menu('publish')
    await settle(true)
    expect(useToast().error).toHaveBeenLastCalledWith(expect.stringContaining('5 ta'))

    vi.mocked(parentSurveysApi.close).mockRejectedValue(
      new ApiError('CONFLICT', "Faqat ochiq so'rovnoma yopiladi", 409),
    )
    document.body.innerHTML = ''
    await mountPanel([survey({ status: 'open', accepting: true })])
    await menu('close')
    expect(useConfirm().state.options.variant).toBe('danger')
    await settle(true)
    expect(useToast().error).toHaveBeenLastCalledWith("Faqat ochiq so'rovnoma yopiladi")
  })

  it('natijalar: KPI, foizlar, yashirin sinf, matnlar', async () => {
    vi.mocked(parentSurveysApi.results).mockResolvedValue(results)
    const w = await mountPanel([survey({ status: 'open', accepting: true })])
    await w.find('[data-testid="survey-title-link"]').trigger('click')
    await flushPromises()
    expect(w.find('[data-testid="result-kpi-coverage"]').text()).toContain('39%')
    expect(w.find('[data-testid="result-kpi-coverage"]').text()).toContain('548 dan')
    expect(w.find('[data-testid="result-kpi-average"]').text()).toContain('3,8')
    expect(w.find('[data-testid="result-kpi-texts"]').text()).toContain('5')
    expect(w.find('[data-testid="result-bar"]').text()).toContain('133 · 62%')
    const scale = w.findAll('[data-testid="result-question"]')[1]!
    const rows = scale.findAll('[data-testid="result-class-row"]').map((r) => r.text())
    expect(rows[0]).toContain('4,1')
    expect(rows[1]).toContain('yashirin (5 tadan kam)')
    expect(w.findAll('[data-testid="result-text"]')).toHaveLength(3)
    await w.find('[data-testid="result-show-all"]').trigger('click')
    expect(w.findAll('[data-testid="result-text"]')).toHaveLength(5)
    await w.find('[data-testid="results-excel"]').trigger('click')
    expect(parentSurveysApi.excel).toHaveBeenCalledWith('s1')
  })
})
