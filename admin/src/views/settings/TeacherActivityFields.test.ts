import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import uz from '@/locales/uz.json'
import { visibleSettingsTabs } from '@/utils/settingsTabs'
import { DEFAULT_TEACHER_ACTIVITY_FORM } from '@/utils/teacherActivityForm'
import TeacherActivityFields from './TeacherActivityFields.vue'

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })
const mountFields = (value = DEFAULT_TEACHER_ACTIVITY_FORM) =>
  mount(TeacherActivityFields, {
    props: { modelValue: value, errors: {} },
    global: { plugins: [i18n] },
  })

describe("O'qituvchilar faolligi sozlamalari", () => {
  it('standart: o`chiq va "avval tasdiq bilan yoqing" izohi', () => {
    const w = mountFields()
    expect(w.find('[data-testid="ta-enabled"] button').attributes('aria-checked')).toBe('false')
    expect(w.find('[data-testid="ta-enable-note"]').text()).toContain('Tasdiq bilan')
    expect(w.find('[data-testid="ta-warn-approve"]').attributes('aria-checked')).toBe('true')
    expect(w.find('[data-testid="ta-warn-help"]').text()).toContain('Tavsiya')
    expect(w.text()).not.toMatch(/Baholangan/)
  })

  it('yoqish va rejim tanlash qiymat chiqaradi', async () => {
    const w = mountFields()
    await w.find('[data-testid="ta-enabled"] button').trigger('click')
    expect(w.emitted('update:modelValue')?.[0]?.[0]).toMatchObject({ enabled: true })
    await w.find('[data-testid="ta-warn-auto"]').trigger('click')
    expect(w.emitted('update:modelValue')?.[1]?.[0]).toMatchObject({ warnMode: 'auto' })
  })

  it('chegara maydoni son sifatida chiqadi', async () => {
    const w = mountFields()
    const input = w.find('input[data-testid="ta-minGradedPct"]')
    await input.setValue('65')
    expect(w.emitted('update:modelValue')?.[0]?.[0]).toMatchObject({ minGradedPct: 65 })
  })

  it('tab faqat superadminga ko`rinadi', () => {
    expect(visibleSettingsTabs(true, () => true)).toContain('teacherActivity')
    expect(visibleSettingsTabs(false, () => true, true)).not.toContain('teacherActivity')
  })
})
