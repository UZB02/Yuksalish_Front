import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import uz from '@/locales/uz.json'
import type { FinanceSettings } from '@/api/types'
import {
  DEFAULT_FINANCE_FORM,
  FINANCE_KEYS,
  enableBlocker,
  financeWarnings,
  validateFinanceSettings,
} from '@/utils/financeSettings'
import { formatSetting } from '@/utils/settingsFormat'
import { visibleSettingsTabs } from '@/utils/settingsTabs'
import FinanceFields from './FinanceFields.vue'

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })
const tr = (k: string, p?: Record<string, unknown>) => i18n.global.t(k, p ?? {})

const mountFields = (value: FinanceSettings, scope?: 'global' | 'school') =>
  mount(FinanceFields, {
    props: { modelValue: value, errors: {}, scope },
    global: { plugins: [i18n] },
  })
const form = (p: Partial<FinanceSettings> = {}): FinanceSettings => ({
  ...DEFAULT_FINANCE_FORM,
  ...p,
})

describe('Moliya sozlamalari: maydonlar', () => {
  it('standartlar backend bilan bir xil', () => {
    expect(DEFAULT_FINANCE_FORM).toMatchObject({
      enabled: false,
      billableMonths: [9, 10, 11, 12, 1, 2, 3, 4, 5],
      dueDay: 10,
      rounding: { step: 100, mode: 'floor' },
      twoPersonThreshold: 1_000_000,
      cashDayClosing: true,
    })
    expect(FINANCE_KEYS).toHaveLength(11)
  })

  it("global qamrovda 'enabled' ko'rinmaydi, izoh bor; maktabda ko'rinadi", () => {
    const g = mountFields(form(), 'global')
    expect(g.findAll('[data-testid="setting-row"]')).toHaveLength(10)
    expect(g.find('[data-testid="finance-switch-enabled"]').exists()).toBe(false)
    expect(g.get('[data-testid="finance-global-note"]').text()).toContain(
      'Moliya faqat maktab bo‘yicha yoqiladi'.replace('‘', "'"),
    )
    const s = mountFields(form(), 'school')
    expect(s.findAll('[data-testid="setting-row"]')).toHaveLength(11)
    expect(s.find('[data-testid="finance-switch-enabled"]').exists()).toBe(true)
    expect(s.find('[data-testid="finance-global-note"]').exists()).toBe(false)
  })

  it("12 ta oy chipi sentyabrdan boshlanadi; bosilsa qo'shiladi/olinadi", async () => {
    const w = mountFields(form())
    const chips = w.findAll('[data-testid^="finance-month-"]')
    expect(chips.map((c) => c.attributes('data-testid')!.slice(14))).toEqual([
      '9',
      '10',
      '11',
      '12',
      '1',
      '2',
      '3',
      '4',
      '5',
      '6',
      '7',
      '8',
    ])
    expect(w.get('[data-testid="finance-month-9"]').attributes('aria-pressed')).toBe('true')
    expect(w.get('[data-testid="finance-month-6"]').attributes('aria-pressed')).toBe('false')
    await w.get('[data-testid="finance-month-6"]').trigger('click')
    expect(w.emitted('update:modelValue')![0]![0]).toMatchObject({
      billableMonths: [9, 10, 11, 12, 1, 2, 3, 4, 5, 6],
    })
    await w.get('[data-testid="finance-month-9"]').trigger('click')
    expect(
      (w.emitted('update:modelValue')![1]![0] as FinanceSettings).billableMonths,
    ).not.toContain(9)
  })

  it("ichma-ich obyekt bitta kalit sifatida o'zgaradi", async () => {
    const w = mountFields(form({ fiscal: { ...DEFAULT_FINANCE_FORM.fiscal, mode: 'local' } }))
    await w
      .get('[data-testid="finance-fiscal-ikpu"] input, input[data-testid="finance-fiscal-ikpu"]')
      .setValue('123')
    const out = w.emitted('update:modelValue')!.at(-1)![0] as FinanceSettings
    expect(out.fiscal).toMatchObject({ mode: 'local', ikpu: '123' })
    expect(out.rounding).toEqual(DEFAULT_FINANCE_FORM.rounding)
  })

  it("fiskal 'off' bo'lsa qo'shimcha maydonlar yashirin", () => {
    expect(mountFields(form()).find('[data-testid="finance-fiscal-ikpu"]').exists()).toBe(false)
  })
})

describe('Moliya sozlamalari: eslatmalar va shartnoma (F4b)', () => {
  const last = (w: ReturnType<typeof mountFields>) =>
    w.emitted('update:modelValue')!.at(-1)![0] as FinanceSettings
  it('standartlar backend bilan bir xil', () => {
    expect(DEFAULT_FINANCE_FORM.reminders).toEqual({
      enabled: true,
      beforeDays: 3,
      afterDue: true,
      paymentNotify: true,
      sendTime: '10:00',
    })
    expect(DEFAULT_FINANCE_FORM.contractFields).toEqual({ pinfl: false, passport: false })
    expect(DEFAULT_FINANCE_FORM.contract.termsText).toBe('')
  })
  it("eslatmalar: maydonlar o'zgaradi, o'chiq bo'lsa qo'shimcha maydonlar yo'q", async () => {
    const w = mountFields(form())
    await w.get('input[data-testid="finance-reminders-before"]').setValue('5')
    expect(last(w).reminders).toMatchObject({ beforeDays: 5, sendTime: '10:00' })
    await w.get('input[data-testid="finance-reminders-time"]').setValue('18:30')
    expect(last(w).reminders.sendTime).toBe('18:30')
    const off = mountFields(
      form({ reminders: { ...DEFAULT_FINANCE_FORM.reminders, enabled: false } }),
    )
    expect(off.find('[data-testid="finance-reminders-before"]').exists()).toBe(false)
    expect(w.text()).toContain('parents.showFinance')
  })
  it('hujjat maydonlari va shartnoma matni', async () => {
    const w = mountFields(form())
    await w.get('[data-testid="finance-cf-pinfl"] input').setValue(true)
    expect(last(w).contractFields).toEqual({ pinfl: true, passport: false })
    await w.get('textarea[data-testid="finance-contract-terms"]').setValue('Shartlar')
    expect(last(w).contract.termsText).toBe('Shartlar')
    await w.get('input[data-testid="finance-contract-mfo"]').setValue('00014')
    expect(last(w).contract.mfo).toBe('00014')
    expect(w.find('[data-testid="finance-contract-tin"]').exists()).toBe(true)
  })
  const v = (p: Partial<FinanceSettings>) => validateFinanceSettings(form(p), tr)
  it('tekshiruv: beforeDays, sendTime, rekvizit uzunligi', () => {
    const r = DEFAULT_FINANCE_FORM.reminders
    expect(v({ reminders: { ...r, beforeDays: 0 } }).reminders).toBeTruthy()
    expect(v({ reminders: { ...r, beforeDays: 11 } }).reminders).toBeTruthy()
    expect(v({ reminders: { ...r, sendTime: '24:00' } }).reminders).toBeTruthy()
    expect(v({ reminders: { ...r, sendTime: '09:05' } }).reminders).toBeUndefined()
    const c = DEFAULT_FINANCE_FORM.contract
    expect(v({ contract: { ...c, termsText: 'x'.repeat(8001) } }).contract).toBeTruthy()
    expect(v({ contract: { ...c, termsText: 'x'.repeat(8000) } }).contract).toBeUndefined()
    expect(v({ contract: { ...c, bankName: 'x'.repeat(201) } }).contract).toBeTruthy()
    expect(v({ contract: { ...c, account: 'x'.repeat(51) } }).contract).toBeTruthy()
    expect(v({ contract: { ...c, mfo: 'x'.repeat(21) } }).contract).toBeTruthy()
    expect(v({ contract: { ...c, tin: 'x'.repeat(21) } }).contract).toBeTruthy()
  })
  it('formatSetting', () => {
    expect(formatSetting(tr, 'contractFields', { pinfl: true, passport: true })).toBe(
      'PINFL, Pasport',
    )
    expect(formatSetting(tr, 'contractFields', { pinfl: false, passport: false })).toBe("Yo'q")
    expect(formatSetting(tr, 'reminders', { ...DEFAULT_FINANCE_FORM.reminders })).toContain('10:00')
  })
})

describe('Moliya sozlamalari: tekshiruv va format', () => {
  const v = (p: Partial<FinanceSettings>) => validateFinanceSettings(form(p), tr)
  it('standart forma xatosiz', () => expect(v({})).toEqual({}))
  it("oylar bo'sh, takror yoki 1..12 dan tashqari -> xato", () => {
    expect(v({ billableMonths: [] }).billableMonths).toBeTruthy()
    expect(v({ billableMonths: [9, 9] }).billableMonths).toBeTruthy()
    expect(v({ billableMonths: [13] }).billableMonths).toBeTruthy()
  })
  it('muddat kuni 1..28 butun', () => {
    expect(v({ dueDay: 0 }).dueDay).toBeTruthy()
    expect(v({ dueDay: 29 }).dueDay).toBeTruthy()
    expect(v({ dueDay: 1.5 }).dueDay).toBeTruthy()
    expect(v({ dueDay: NaN }).dueDay).toBeTruthy()
    expect(v({ dueDay: 28 }).dueDay).toBeUndefined()
  })
  it('chegara kunlari, chegara summa, fiskal', () => {
    const mm = DEFAULT_FINANCE_FORM.midMonthRule
    expect(v({ midMonthRule: { ...mm, arriveCutoffDay: 32 } }).midMonthRule).toBeTruthy()
    expect(v({ midMonthRule: { ...mm, leaveCutoffDay: 0 } }).midMonthRule).toBeTruthy()
    expect(v({ twoPersonThreshold: -1 }).twoPersonThreshold).toBeTruthy()
    expect(v({ twoPersonThreshold: 0 }).twoPersonThreshold).toBeUndefined()
    const f = DEFAULT_FINANCE_FORM.fiscal
    expect(v({ fiscal: { ...f, vatPercent: 101 } }).fiscal).toBeTruthy()
    expect(v({ fiscal: { ...f, ikpu: 'x'.repeat(51) } }).fiscal).toBeTruthy()
    expect(v({ fiscal: { ...f, tin: 'x'.repeat(21) } }).fiscal).toBeTruthy()
  })
  it('enableBlocker: oylar bo`sh yoki muddat noto`g`ri bo`lsa matn qaytaradi', () => {
    expect(enableBlocker(form(), tr)).toBe('')
    expect(enableBlocker(form({ billableMonths: [] }), tr)).toContain('oy')
    expect(enableBlocker(form({ dueDay: 40 }), tr)).toContain('1 dan 28')
  })
  it("ogohlantirish: faqat yoqiq moliyada hisob qoidalari o'zgarsa", () => {
    const on = form({ enabled: true })
    expect(financeWarnings(on, { ...on, dueDay: 12 }, tr)).toHaveLength(1)
    expect(financeWarnings(on, { ...on, cashDayClosing: false }, tr)).toEqual([])
    expect(financeWarnings(form(), form({ dueDay: 12 }), tr)).toEqual([])
  })
  it('formatSetting moliya kalitlarini odam tilida beradi', () => {
    expect(formatSetting(tr, 'billableMonths', [1, 9])).toBe('Sen, Yan')
    expect(formatSetting(tr, 'dueDay', 10)).toBe('10-kun')
    expect(formatSetting(tr, 'rounding', { step: 100, mode: 'floor' })).toContain('100')
    expect(formatSetting(tr, 'enabled', true)).toBe('Ha')
  })
  it("Moliya tabi faqat superadminda; maktab admini ko'rmaydi", () => {
    expect(visibleSettingsTabs(true, () => false)).toContain('finance')
    expect(visibleSettingsTabs(false, () => true, true)).not.toContain('finance')
    expect(visibleSettingsTabs(false, () => true)).not.toContain('finance')
  })
})
