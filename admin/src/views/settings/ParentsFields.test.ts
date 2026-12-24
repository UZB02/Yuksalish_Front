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
      showExamTopics: false,
      showComments: false,
      showConductTeacher: false,
      showReportCard: false,
      showHomeroomPhone: true,
      afterLeave: 'close',
      showPastYears: false,
      gradeNotify: 'digest',
      digestTime: '19:00',
      digestIncludeConduct: true,
      digestIncludeAttendance: true,
      examNotify: true,
      weeklyDigest: false,
      weeklyDay: 6,
      weeklyTime: '10:00',
      surveys: false,
      homework: false,
      absenceNotify: { mode: 'delayed', delayMinutes: 15, endOfDayTime: '15:00' },
    })
    expect(PARENTS_KEYS).toHaveLength(30)
  })

  it("eski sozlamada 'surveys' bo'lmasa o'chiq ko'rsatiladi", () => {
    const old = { ...DEFAULT_PARENTS_FORM } as Partial<ParentsSettings>
    delete old.surveys
    const w = mountFields(old as ParentsSettings)
    expect(w.get('[data-testid="parents-switch-surveys"] button').attributes('aria-checked')).toBe(
      'false',
    )
  })

  it("barcha maydonlar o'zbekcha yorliq va izoh bilan ko'rinadi", () => {
    const w = mountFields(DEFAULT_PARENTS_FORM)
    expect(w.findAll('[data-testid="setting-row"]')).toHaveLength(28)
    const text = w.text()
    expect(text).toContain('Ota-ona kabineti yoqilgan')
    expect(text).toContain("O'qituvchi izohlari")
    expect(text).toContain("Moliya (qoldiq, to'lovlar, kvitansiya)")
    expect(text).toContain("Maktabda moliya ham yoqilgan bo'lishi kerak")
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

  it("'kun oxirida' rejimida vaqt maydoni chiqadi, standart 15:00, o'zgarish payloadda", async () => {
    const eod = {
      ...DEFAULT_PARENTS_FORM,
      absenceNotify: { mode: 'end_of_day' as const, delayMinutes: 15 },
    }
    const w = mountFields(eod)
    expect(w.find('[data-testid="parents-absence-delay"]').exists()).toBe(false)
    const input = w.get('[data-testid="parents-absence-endtime"]')
    const el = (input.element.tagName === 'INPUT' ? input : input.get('input'))
      .element as HTMLInputElement
    expect(el.value).toBe('15:00')
    await (input.element.tagName === 'INPUT' ? input : input.get('input')).setValue('16:30')
    const ev = w.emitted('update:modelValue')!
    expect((ev.at(-1)![0] as ParentsSettings).absenceNotify).toEqual({
      mode: 'end_of_day',
      delayMinutes: 15,
      endOfDayTime: '16:30',
    })
    expect(
      mountFields(DEFAULT_PARENTS_FORM).find('[data-testid="parents-absence-endtime"]').exists(),
    ).toBe(false)
    expect(w.get('[data-testid="parents-absence-rules"]').text()).toContain('21:00')
  })

  it("'kun oxirida' vaqti noto'g'ri bo'lsa xato", () => {
    const bad = {
      ...DEFAULT_PARENTS_FORM,
      absenceNotify: { mode: 'end_of_day' as const, delayMinutes: 15, endOfDayTime: '25:99' },
    }
    expect(validateParentsSettings(bad, tr).absenceNotify).toContain('SS:DD')
    const ok = { ...bad, absenceNotify: { ...bad.absenceNotify, endOfDayTime: '15:00' } }
    expect(validateParentsSettings(ok, tr).absenceNotify).toBeUndefined()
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

  it("baho rejimiga qarab maydonlar: yakun vaqti va qo'shimchalar faqat digest/low_instant", () => {
    const sel = (m: ParentsSettings['gradeNotify']) =>
      mountFields({ ...DEFAULT_PARENTS_FORM, gradeNotify: m })
    for (const m of ['digest', 'low_instant'] as const) {
      const w = sel(m)
      expect(w.find('[data-testid="parents-digest-time"]').exists()).toBe(true)
      expect(w.find('[data-testid="parents-switch-digestIncludeConduct"]').exists()).toBe(true)
      expect(w.find('[data-testid="parents-switch-digestIncludeAttendance"]').exists()).toBe(true)
      expect(w.get('[data-testid="parents-digest-rules"]').text()).toContain('21:00')
    }
    for (const m of ['instant', 'off'] as const) {
      const w = sel(m)
      expect(w.find('[data-testid="parents-digest-time"]').exists()).toBe(false)
      expect(w.find('[data-testid="parents-switch-digestIncludeConduct"]').exists()).toBe(false)
      expect(w.find('[data-testid="parents-switch-digestIncludeAttendance"]').exists()).toBe(false)
      expect(w.find('[data-testid="parents-switch-examNotify"]').exists()).toBe(true)
      expect(w.findAll('[data-testid="setting-row"]')).toHaveLength(25)
    }
  })

  it('haftalik yakun: kun va vaqt faqat yoqilganda, tungi vaqt xato', async () => {
    const off = mountFields(DEFAULT_PARENTS_FORM)
    expect(off.find('[data-testid="parents-weekly-day"]').exists()).toBe(false)
    expect(off.find('[data-testid="parents-weekly-time"]').exists()).toBe(false)
    expect(
      off.get('[data-testid="parents-switch-weeklyDigest"] button').attributes('aria-checked'),
    ).toBe('false')
    const on = mountFields({ ...DEFAULT_PARENTS_FORM, weeklyDigest: true })
    expect(on.get('[data-testid="parents-weekly-day"]').text()).toContain('Shanba')
    const time = on.get('[data-testid="parents-weekly-time"]')
    await (time.element.tagName === 'INPUT' ? time : time.get('input')).setValue('11:30')
    expect((on.emitted('update:modelValue')!.at(-1)![0] as ParentsSettings).weeklyTime).toBe(
      '11:30',
    )
    const v = { ...DEFAULT_PARENTS_FORM, weeklyDigest: true }
    expect(validateParentsSettings({ ...v, weeklyTime: '22:00' }, tr).weeklyTime).toContain('21:00')
    expect(validateParentsSettings({ ...v, weeklyTime: '6:6' }, tr).weeklyTime).toContain('SS:DD')
    expect(validateParentsSettings({ ...v, weeklyTime: '10:00' }, tr).weeklyTime).toBeUndefined()
    expect(
      validateParentsSettings({ ...DEFAULT_PARENTS_FORM, weeklyTime: '22:00' }, tr).weeklyTime,
    ).toBeUndefined()
    expect(formatSetting(tr, 'weeklyDay', 0)).toBe('Ya')
    expect(formatSetting(tr, 'weeklyDay', 6)).toBe('Sh')
  })

  it("eski saqlangan sozlamada yangi maydonlar yo'q bo'lsa standart ko'rinadi", () => {
    const old = { ...DEFAULT_PARENTS_FORM } as Partial<ParentsSettings>
    delete old.gradeNotify
    delete old.digestTime
    delete old.digestIncludeConduct
    delete old.examNotify
    delete old.showExamTopics
    const w = mountFields(old as ParentsSettings)
    const time = w.get('[data-testid="parents-digest-time"]')
    const el = (time.element.tagName === 'INPUT' ? time : time.get('input'))
      .element as HTMLInputElement
    expect(el.value).toBe('19:00')
    expect(w.get('[data-testid="parents-grade-mode"]').text()).toContain('Kunlik yakun')
    expect(
      w.get('[data-testid="parents-switch-examNotify"] button').attributes('aria-checked'),
    ).toBe('true')
    // Standarti false bo'lgan bayroq yo'q bo'lsa o'chiq ko'rinadi
    expect(
      w.get('[data-testid="parents-switch-showExamTopics"] button').attributes('aria-checked'),
    ).toBe('false')
  })

  it("tabel bayrog'i eski sozlamada yo'q bo'lsa o'chiq ko'rinadi", () => {
    const old = { ...DEFAULT_PARENTS_FORM } as Partial<ParentsSettings>
    delete old.showReportCard
    const w = mountFields(old as ParentsSettings)
    expect(
      w.get('[data-testid="parents-switch-showReportCard"] button').attributes('aria-checked'),
    ).toBe('false')
  })

  it("rejim va vaqt o'zgarishi payloadda, noto'g'ri vaqt xato beradi", async () => {
    const w = mountFields(DEFAULT_PARENTS_FORM)
    const time = w.get('[data-testid="parents-digest-time"]')
    await (time.element.tagName === 'INPUT' ? time : time.get('input')).setValue('20:30')
    expect((w.emitted('update:modelValue')!.at(-1)![0] as ParentsSettings).digestTime).toBe('20:30')
    await w.get('[data-testid="parents-switch-examNotify"] button').trigger('click')
    expect((w.emitted('update:modelValue')!.at(-1)![0] as ParentsSettings).examNotify).toBe(false)
    const bad = { ...DEFAULT_PARENTS_FORM, digestTime: '25:99' }
    expect(validateParentsSettings(bad, tr).digestTime).toContain('SS:DD')
    expect(
      validateParentsSettings({ ...bad, gradeNotify: 'instant' }, tr).digestTime,
    ).toBeUndefined()
    expect(validateParentsSettings(DEFAULT_PARENTS_FORM, tr)).toEqual({})
    expect(formatSetting(tr, 'gradeNotify', 'low_instant')).toContain('"2"')
  })

  it("faqat superadmin 'parents' bo'limini ko'radi", () => {
    expect(visibleSettingsTabs(true, () => true)).toContain('parents')
    expect(visibleSettingsTabs(false, () => true, true)).not.toContain('parents')
  })
})
