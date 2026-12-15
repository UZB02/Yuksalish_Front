import { afterEach, describe, expect, it } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import uz from '@/locales/uz.json'
import { __resetBodyLock } from '@/composables/useBodyLock'
import InterviewModal from './InterviewModal.vue'

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })
const criteria = [
  { key: 'speech', title: 'Nutq' },
  { key: 'logic', title: 'Mantiq' },
]
const mountModal = (
  interview = null as null | {
    scores: { key: string; value: number }[]
    total: number
    comment: string
    by: null
    at: null
  },
) =>
  mount(InterviewModal, {
    props: { open: true, leadName: 'Ali', criteria, interview },
    global: { plugins: [i18n] },
    attachTo: document.body,
  })
const q = (s: string) => document.body.querySelector<HTMLElement>(s)!

afterEach(() => {
  document.body.innerHTML = ''
  __resetBodyLock()
})

describe('InterviewModal: validatsiya', () => {
  it("hech narsa baholanmagan: xato, 'save' chiqmaydi", async () => {
    const w = mountModal()
    await flushPromises()
    q('form').dispatchEvent(new Event('submit'))
    await flushPromises()
    expect(q('[data-testid="interview-error"]').textContent).toContain('Kamida bitta')
    expect(w.emitted('save')).toBeUndefined()
    w.unmount()
  })

  it("ba'zi mezonlar baholanmagan: xato", async () => {
    const w = mountModal()
    await flushPromises()
    q('[data-testid="score-speech-4"]').click()
    await flushPromises()
    q('form').dispatchEvent(new Event('submit'))
    await flushPromises()
    expect(q('[data-testid="interview-error"]').textContent).toContain('Barcha mezonlarni')
    expect(w.emitted('save')).toBeUndefined()
    w.unmount()
  })

  it("to'liq baholash: 1-5 ballar va izoh yuboriladi", async () => {
    const w = mountModal()
    await flushPromises()
    q('[data-testid="score-speech-4"]').click()
    q('[data-testid="score-logic-5"]').click()
    await flushPromises()
    const ta = q('#interview-comment') as HTMLTextAreaElement
    ta.value = ' Ishonchli '
    ta.dispatchEvent(new Event('input'))
    q('form').dispatchEvent(new Event('submit'))
    await flushPromises()
    expect(w.emitted('save')![0]).toEqual([
      {
        scores: [
          { key: 'speech', value: 4 },
          { key: 'logic', value: 5 },
        ],
        comment: 'Ishonchli',
      },
    ])
    w.unmount()
  })

  it("mavjud baholash oynada to'ldiriladi", async () => {
    const w = mountModal({
      scores: [
        { key: 'speech', value: 3 },
        { key: 'logic', value: 2 },
      ],
      total: 5,
      comment: 'x',
      by: null,
      at: null,
    })
    await flushPromises()
    expect((q('[data-testid="score-speech-3"]') as HTMLInputElement).checked).toBe(true)
    expect((q('[data-testid="score-logic-2"]') as HTMLInputElement).checked).toBe(true)
    w.unmount()
  })
})
