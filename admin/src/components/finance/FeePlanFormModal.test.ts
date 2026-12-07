import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import uz from '@/locales/uz.json'
import { ApiError } from '@/api/errors'
import FeePlanFormModal from './FeePlanFormModal.vue'

const classesList = vi.fn()
const createFeePlan = vi.fn()

vi.mock('@/api/classes.api', () => ({
  classesApi: { list: (...a: unknown[]) => classesList(...a) },
}))
vi.mock('@/api/finance.api', () => ({
  financeApi: { createFeePlan: (...a: unknown[]) => createFeePlan(...a), updateFeePlan: vi.fn() },
}))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })
let wrapper: VueWrapper | null = null
async function mountForm() {
  const pinia = createPinia()
  setActivePinia(pinia)
  wrapper = mount(FeePlanFormModal, {
    props: {
      open: true,
      plan: null,
      years: [{ value: 'y1', label: '2026-2027' }],
      defaultYearId: 'y1',
    },
    global: { plugins: [pinia, i18n] },
    attachTo: document.body,
  })
  await flushPromises()
}
const q = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`)

beforeEach(() => {
  classesList.mockReset()
  createFeePlan.mockReset()
})
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  document.body.innerHTML = ''
})

describe('Tarif formasi', () => {
  it('sinflar ruxsati yo`q (403): sinf tanlovi yashiriladi, darajalar qoladi', async () => {
    classesList.mockRejectedValue(new ApiError('FORBIDDEN', 'Ruxsat yo`q', 403))
    await mountForm()
    expect(q('plan-classes')).toBeNull()
    expect(q('plan-grade-5')).not.toBeNull()
  })

  it('sinflar bo`lsa ko`rinadi; nom + summa + daraja bilan yaratiladi', async () => {
    classesList.mockResolvedValue({ items: [{ id: 'k1', name: '5-A' }], meta: {} })
    createFeePlan.mockResolvedValue({ id: 'p1' })
    await mountForm()
    expect(q('plan-classes')).not.toBeNull()
    expect(q('plan-submit')!.hasAttribute('disabled')).toBe(true)
    const name = q('plan-name') as HTMLInputElement
    name.value = '5–9 sinflar'
    name.dispatchEvent(new Event('input'))
    const money = q('money-input') as HTMLInputElement
    money.value = '1650000'
    money.dispatchEvent(new Event('input'))
    q('plan-grade-6')!.click()
    q('plan-grade-5')!.click()
    await flushPromises()
    q('plan-submit')!.click()
    await flushPromises()
    expect(createFeePlan).toHaveBeenCalledWith({
      name: '5–9 sinflar',
      classIds: [],
      gradeLevels: [5, 6],
      monthlyAmount: 1_650_000,
      dueDay: null,
      academicYearId: 'y1',
    })
  })
})
