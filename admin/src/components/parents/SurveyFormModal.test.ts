import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DOMWrapper, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import uz from '@/locales/uz.json'
import { classesApi } from '@/api/classes.api'
import { parentSurveysApi } from '@/api/parentSurveys.api'
import type { Survey } from '@/api/types'
import { __resetBodyLock } from '@/composables/useBodyLock'
import { selectOption } from '@/test-utils/selectOption'
import SurveyFormModal from './SurveyFormModal.vue'

vi.mock('@/api/classes.api', () => ({ classesApi: { list: vi.fn() } }))
vi.mock('@/api/students.api', () => ({ studentsApi: { list: vi.fn(), get: vi.fn() } }))
vi.mock('@/api/parentSurveys.api', () => ({
  parentSurveysApi: { create: vi.fn(), update: vi.fn() },
}))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })

async function mountModal(survey: Survey | null = null) {
  const w = mount(SurveyFormModal, {
    props: { open: true, survey },
    global: { plugins: [i18n] },
    attachTo: document.body,
  })
  await flushPromises()
  return w
}
const all = <T extends Element = HTMLElement>(id: string) => [
  ...document.body.querySelectorAll<T & Element>(`[data-testid="${id}"]`),
]
const click = async (id: string, i = 0) => {
  ;(all(id)[i] as HTMLElement).click()
  await flushPromises()
}
async function type(el: Element, value: string) {
  const input = (el.matches('input') ? el : el.querySelector('input')) as HTMLInputElement
  input.value = value
  input.dispatchEvent(new Event('input'))
  await flushPromises()
}

beforeEach(() => {
  setActivePinia(createPinia())
  vi.mocked(classesApi.list).mockResolvedValue({
    items: [],
    meta: { page: 1, limit: 100, total: 0, totalPages: 1 },
  })
})
afterEach(() => {
  document.body.innerHTML = ''
  __resetBodyLock()
  vi.clearAllMocks()
})

describe('SurveyFormModal', () => {
  it("bo'sh forma: sarlavha, savol matni va 2 ta variant talab qilinadi", async () => {
    await mountModal()
    await click('survey-submit')
    const text = document.body.textContent!
    expect(text).toContain('Sarlavhani kiriting')
    expect(text).toContain('Savol matnini kiriting')
    expect(text).toContain('Kamida 2 ta variant kerak')
    expect(parentSurveysApi.create).not.toHaveBeenCalled()
  })

  it("savollar soni 1-20: hammasi o'chirilsa xato, 20 tada qo'shish yo'q", async () => {
    await mountModal()
    await click('question-remove')
    await click('survey-submit')
    expect(document.body.textContent).toContain("1 tadan 20 tagacha savol bo'lishi kerak")
    for (let i = 0; i < 20; i++) await click('question-add')
    expect(all('survey-question')).toHaveLength(20)
    expect(all('question-add')).toHaveLength(0)
  })

  it("savol qo'shish, tartib, tur va yuboriladigan qiymat", async () => {
    vi.mocked(parentSurveysApi.create).mockResolvedValue({} as never)
    const w = await mountModal()
    await type(all('survey-title')[0]!, ' Oshxona ')
    await type(all('question-text')[0]!, 'Birinchi')
    const opts = all('question-option')
    await type(opts[0]!, 'Ha')
    await type(opts[1]!, "Yo'q")
    await click('question-add')
    await type(all('question-text')[1]!, 'Ikkinchi')
    const second = new DOMWrapper(all('survey-question')[1]!)
    await selectOption(second, 'Matnli javob')
    await flushPromises()
    await click('question-up', 1)
    await click('survey-submit')
    const payload = vi.mocked(parentSurveysApi.create).mock.calls[0]![0]
    expect(payload).toMatchObject({
      title: 'Oshxona',
      audience: { type: 'school' },
      anonymous: false,
      closesAt: null,
    })
    expect(payload.questions).toEqual([
      { type: 'text', text: 'Ikkinchi', options: [], required: true },
      { type: 'single', text: 'Birinchi', options: ['Ha', "Yo'q"], required: true },
    ])
    expect(w.emitted('saved')).toBeTruthy()
  })

  it("javob kelgan so'rovnoma: faqat muddat, anonim o'zgarmaydi", async () => {
    vi.mocked(parentSurveysApi.update).mockResolvedValue({} as never)
    await mountModal({
      id: 's1',
      title: 'T',
      description: '',
      audience: { type: 'school', classes: [], studentIds: [] },
      anonymous: true,
      perChild: false,
      questions: [{ id: 'q1', type: 'text', text: 'S', options: [], required: false }],
      status: 'open',
      responseCount: 3,
      closesAt: null,
    } as unknown as Survey)
    expect(all('survey-locked')[0]!.textContent).toContain("faqat muddatni o'zgartirish mumkin")
    expect(all('survey-anonymous')[0]!.querySelector('button')!.hasAttribute('disabled')).toBe(true)
    const date = all('survey-closes')[0]!
    await type(date, '2099-01-05')
    await click('survey-submit')
    expect(parentSurveysApi.update).toHaveBeenCalledWith('s1', {
      closesAt: '2099-01-05T23:59:59+05:00',
    })
  })
})
