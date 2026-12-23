import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import uz from '@/locales/uz.json'
import type { Role } from '@/api/types'
import { useAuthStore } from '@/stores/auth'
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
        ParentAnnouncementsPanel: { template: '<div data-testid="announce-panel" />' },
        ParentEventsPanel: { template: '<div data-testid="events-panel" />' },
        ParentSurveysPanel: { template: '<div data-testid="surveys-panel" />' },
        NeedsSchool: { template: '<div data-testid="needs-school" />' },
      },
    },
  })

function loginAs(role: Role, permissions: string[] = []) {
  useAuthStore().user = { id: 'u1', role, permissions } as never
}

describe('ParentsView', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    needsSchool.value = false
    loginAs('superadmin')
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

  it("E'lonlar yorlig'i: superadmin ko'radi va ochadi", async () => {
    const w = mountView()
    await w.find('[data-testid="parents-tab-announcements"]').trigger('click')
    expect(w.find('[data-testid="announce-panel"]').exists()).toBe(true)
    expect(w.find('[data-testid="links-panel"]').exists()).toBe(false)
    expect(w.find('[data-testid="open-excel-import"]').exists()).toBe(false)
  })

  it("faqat parents.manage: E'lonlar yorlig'i yo'q", () => {
    loginAs('school_admin', ['parents.manage'])
    const w = mountView()
    expect(w.find('[data-testid="parents-tab-links"]').exists()).toBe(true)
    expect(w.find('[data-testid="parents-tab-announcements"]').exists()).toBe(false)
  })

  it("parents.announce bilan (manage'siz): faqat E'lonlar va Tadbirlar yorliqlari, boshqa panellar yo'q", () => {
    loginAs('school_admin', ['parents.announce'])
    const w = mountView()
    expect(w.find('[data-testid="parents-tab-announcements"]').exists()).toBe(true)
    expect(w.find('[data-testid="parents-tab-links"]').exists()).toBe(false)
    expect(w.find('[data-testid="parents-tab-coverage"]').exists()).toBe(false)
    expect(w.find('[data-testid="announce-panel"]').exists()).toBe(true)
    expect(w.find('[data-testid="links-panel"]').exists()).toBe(false)
  })

  it("sinf rahbari (parents.announce.class): faqat E'lonlar yorlig'i", () => {
    loginAs('teacher', ['parents.announce.class'])
    const w = mountView()
    expect(w.findAll('[role="tab"]').map((x) => x.attributes('data-testid'))).toEqual([
      'parents-tab-announcements',
      'parents-tab-events',
    ])
    expect(w.find('[data-testid="announce-panel"]').exists()).toBe(true)
  })

  it("tadbirlar yorlig'i: faqat parents.announce(.class) bilan", async () => {
    loginAs('teacher', ['parents.announce.class'])
    const w = mountView()
    await w.get('[data-testid="parents-tab-events"]').trigger('click')
    expect(w.find('[data-testid="events-panel"]').exists()).toBe(true)

    loginAs('school_admin', ['parents.manage'])
    const other = mountView()
    expect(other.find('[data-testid="parents-tab-events"]').exists()).toBe(false)
    expect(other.find('[data-testid="events-panel"]').exists()).toBe(false)
  })

  it("So'rovnomalar yorlig'i faqat parents.surveys ruxsatida", async () => {
    loginAs('school_admin', ['parents.manage'])
    expect(mountView().find('[data-testid="parents-tab-surveys"]').exists()).toBe(false)
    loginAs('school_admin', ['parents.surveys'])
    const w = mountView()
    expect(w.findAll('[role="tab"]')).toHaveLength(1)
    expect(w.find('[data-testid="surveys-panel"]').exists()).toBe(true)
  })
})
