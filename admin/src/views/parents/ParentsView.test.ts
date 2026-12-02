import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import uz from '@/locales/uz.json'
import ParentsView from './ParentsView.vue'

const needsSchool = ref(false)
vi.mock('@/composables/useNeedsSchool', () => ({ useNeedsSchool: () => needsSchool }))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })

const mountView = () =>
  mount(ParentsView, {
    global: {
      plugins: [i18n],
      stubs: {
        ParentsPanel: { template: '<div data-testid="links-panel" />' },
        ParentsCoveragePanel: { template: '<div data-testid="coverage-panel" />' },
        NeedsSchool: { template: '<div data-testid="needs-school" />' },
      },
    },
  })

describe('ParentsView', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    needsSchool.value = false
  })

  it("maktab tanlangan: standart 'Bog'lanishlar' paneli ko'rinadi (regressiya: v-if zanjiri)", () => {
    const w = mountView()
    expect(w.find('[data-testid="links-panel"]').exists()).toBe(true)
    expect(w.find('[data-testid="coverage-panel"]').exists()).toBe(false)
  })

  it("'Qamrov' tabi bosilsa qamrov paneli ko'rinadi", async () => {
    const w = mountView()
    await w.find('[data-testid="parents-tab-coverage"]').trigger('click')
    expect(w.find('[data-testid="coverage-panel"]').exists()).toBe(true)
    expect(w.find('[data-testid="links-panel"]').exists()).toBe(false)
  })

  it("maktab tanlanmagan: faqat 'maktab tanlang' ko'rinadi, panellar yo'q", () => {
    needsSchool.value = true
    const w = mountView()
    expect(w.find('[data-testid="needs-school"]').exists()).toBe(true)
    expect(w.find('[data-testid="links-panel"]').exists()).toBe(false)
    expect(w.find('[data-testid="coverage-panel"]').exists()).toBe(false)
  })

  it("'Excel import' tugmasi faqat Bog'lanishlar tabida", async () => {
    const w = mountView()
    expect(w.find('[data-testid="open-excel-import"]').exists()).toBe(true)
    await w.find('[data-testid="parents-tab-coverage"]').trigger('click')
    expect(w.find('[data-testid="open-excel-import"]').exists()).toBe(false)
  })
})
