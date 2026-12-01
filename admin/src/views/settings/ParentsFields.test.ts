import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import uz from '@/locales/uz.json'
import type { ParentsSettings } from '@/api/types'
import {
  DEFAULT_PARENTS_FORM,
  PARENTS_KEYS,
  validateParentsSettings,
} from '@/utils/parentsSettings'
import { formatSetting } from '@/utils/settingsFormat'
import { visibleSettingsTabs } from '@/utils/settingsTabs'
import ParentsFields from './ParentsFields.vue'

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })
const tr = (k: string, p?: Record<string, unknown>) => i18n.global.t(k, p ?? {})

const mountFields = (value: ParentsSettings) =>
  mount(ParentsFields, {
    props: { modelValue: value, errors: {} },
    global: { plugins: [i18n] },
  })

describe('Ota-ona kabineti sozlamalari', () => {
  it('standartlar backend bilan bir xil', () => {
    expect(DEFAULT_PARENTS_FORM).toMatchObject({
      enabled: false,
      autoLinkByPhone: true,
      showComments: false,
      showConductTeacher: false,
      showHomeroomPhone: true,
      afterLeave: 'close',
      showPastYears: false,
      absenceNotify: { mode: 'delayed', delayMinutes: 15 },
    })
    expect(PARENTS_KEYS).toHaveLength(16)
  })

  it("barcha maydonlar o'zbekcha yorliq va izoh bilan ko'rinadi", () => {
    const w = mountFields(DEFAULT_PARENTS_FORM)
    expect(w.findAll('[data-testid="setting-row"]')).toHaveLength(16)
    const text = w.text()
    expect(text).toContain('Ota-ona kabineti yoqilgan')
    expect(text).toContain("O'qituvchi izohlari")
    expect(text).toContain('Kelmagani haqida xabar')
    expect(w.get('[data-testid="parents-disabled-note"]').text()).toContain("hozircha o'chiq")
  })

  it("'kechikish bilan' rejimida daqiqa maydoni chiqadi, boshqa rejimda yo'q", () => {
    expect(
      mountFields(DEFAULT_PARENTS_FORM).find('[data-testid="parents-absence-delay"]').exists(),
    ).toBe(true)
    const off = {
      ...DEFAULT_PARENTS_FORM,
      absenceNotify: { mode: 'off' as const, delayMinutes: 15 },
    }
    expect(mountFields(off).find('[data-testid="parents-absence-delay"]').exists()).toBe(false)
  })

  it("almashtirgich o'zgarishi to'liq qiymatni chiqaradi", async () => {
    const w = mountFields(DEFAULT_PARENTS_FORM)
    await w.get('[data-testid="parents-switch-showComments"] button').trigger('click')
    const ev = w.emitted('update:modelValue')
    expect(ev).toBeTruthy()
    expect((ev![0]![0] as ParentsSettings).showComments).toBe(true)
  })

  it('tekshiruv: kechikish 0..720 butun son', () => {
    const bad = {
      ...DEFAULT_PARENTS_FORM,
      absenceNotify: { mode: 'delayed' as const, delayMinutes: 900 },
    }
    expect(validateParentsSettings(bad, tr).absenceNotify).toContain('720')
    expect(validateParentsSettings(DEFAULT_PARENTS_FORM, tr)).toEqual({})
    const off = { ...bad, absenceNotify: { mode: 'off' as const, delayMinutes: 900 } }
    expect(validateParentsSettings(off, tr)).toEqual({})
  })

  it('xulosa matni', () => {
    expect(formatSetting(tr, 'absenceNotify', { mode: 'delayed', delayMinutes: 15 })).toBe(
      '15 daqiqadan keyin',
    )
    expect(formatSetting(tr, 'afterLeave', 'keep')).toBe("Ko'rinadi")
  })

  it("faqat superadmin 'parents' bo'limini ko'radi", () => {
    expect(visibleSettingsTabs(true, () => true)).toContain('parents')
    expect(visibleSettingsTabs(false, () => true, true)).not.toContain('parents')
  })
})
