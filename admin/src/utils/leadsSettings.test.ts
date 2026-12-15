import { describe, expect, it } from 'vitest'
import { i18n } from '@/i18n'
import {
  DEFAULT_LEADS_FORM,
  LEADS_KEYS,
  LEADS_OWN_KEYS,
  slugifyKey,
  templateVarsIn,
  validateLeadsSettings,
} from './leadsSettings'

const t = (k: string, p?: Record<string, unknown>) => i18n.global.t(k, p ?? {}) as string
const ok = {
  ...DEFAULT_LEADS_FORM,
  lostReasons: ['Narx'],
  documents: [{ key: 'a', title: 'A', required: true }],
  interviewCriteria: [{ key: 'speech', title: 'Nutq' }],
  messageTemplates: [{ key: 'x', title: 'X', text: 'Salom {ota_ona}, {bola}' }],
}

describe('slugifyKey', () => {
  it("o'zbek apostroflari tushiriladi, bo'shliq va belgilar _ bo'ladi", () => {
    expect(slugifyKey("Tug'ilganlik guvohnomasi")).toBe('tugilganlik_guvohnomasi')
    expect(slugifyKey('3x4 rasm (rangli)')).toBe('3x4_rasm_rangli')
    expect(slugifyKey('  O‘qish  ')).toBe('oqish')
  })
  it("takror bo'lsa _2, _3; bo'sh nom uchun zaxira kalit; 40 belgidan oshmaydi", () => {
    expect(slugifyKey('Nutq', ['nutq'])).toBe('nutq_2')
    expect(slugifyKey('Nutq', ['nutq', 'nutq_2'])).toBe('nutq_3')
    expect(slugifyKey('???', [], 'shablon')).toBe('shablon')
    expect(slugifyKey('a'.repeat(100)).length).toBeLessThanOrEqual(40)
    expect(slugifyKey('a'.repeat(100), ['a'.repeat(34)]).length).toBeLessThanOrEqual(40)
  })
  it('templateVarsIn', () => {
    expect(templateVarsIn('{bola} va {ota_ona} {x}')).toEqual(['bola', 'ota_ona', 'x'])
  })
})

describe('kalitlar', () => {
  it('maktab admini uchun enabled yo`q', () => {
    expect(LEADS_KEYS).toContain('enabled')
    expect(LEADS_OWN_KEYS).not.toContain('enabled')
  })
})

describe('validateLeadsSettings', () => {
  it("to'g'ri qiymatlarda xato yo'q", () => {
    expect(validateLeadsSettings(ok, t)).toEqual({})
  })
  it('sonlar chegarasi va vaqt', () => {
    const e = validateLeadsSettings(
      { ...ok, retentionDays: 0, firstContactSlaHours: 721, digestTime: '', quietFrom: '25:00' },
      t,
    )
    expect(Object.keys(e).sort()).toEqual(
      ['digestTime', 'firstContactSlaHours', 'quietFrom', 'retentionDays'].sort(),
    )
    expect(validateLeadsSettings({ ...ok, retentionDays: NaN }, t).retentionDays).toBeTruthy()
  })
  it("sabablar: bo'sh ro'yxat, bo'sh nom, takror", () => {
    expect(validateLeadsSettings({ ...ok, lostReasons: [] }, t).lostReasons).toContain('Kamida')
    expect(validateLeadsSettings({ ...ok, lostReasons: ['a', ' '] }, t).lostReasons).toBeTruthy()
    expect(
      validateLeadsSettings({ ...ok, lostReasons: ['Uzoq', 'uzoq'] }, t).lostReasons,
    ).toContain('Takroriy')
  })
  it('hujjat/mezon: bo`sh nom, noto`g`ri va takroriy kalit', () => {
    const d = (documents: typeof ok.documents) => validateLeadsSettings({ ...ok, documents }, t)
    expect(d([{ key: 'a', title: '', required: false }]).documents).toBeTruthy()
    expect(d([{ key: 'A b', title: 'X', required: false }]).documents).toContain('Kalit')
    expect(
      d([
        { key: 'a', title: 'X', required: false },
        { key: 'a', title: 'Y', required: false },
      ]).documents,
    ).toContain('takrorlan')
    const c = validateLeadsSettings({ ...ok, interviewCriteria: [{ key: '', title: 'Nutq' }] }, t)
    expect(c.interviewCriteria).toBeTruthy()
  })
  it("shablon: bo'sh matn va noma'lum o'zgaruvchi", () => {
    const m = (text: string) =>
      validateLeadsSettings({ ...ok, messageTemplates: [{ key: 'x', title: 'Test', text }] }, t)
    expect(m(' ').messageTemplates).toContain('Test')
    expect(m('Salom {yosh}').messageTemplates).toContain('{yosh}')
    expect(m('{bola} {sana}').messageTemplates).toBeUndefined()
    expect(m('x'.repeat(1001)).messageTemplates).toBeTruthy()
  })
})

describe('L7: saqlash muddatlari', () => {
  const t = (k: string, p?: Record<string, unknown>) => `${k}:${JSON.stringify(p ?? {})}`
  it('standart qiymatlar: tozalash o`chiq, 90 / 365 kun', () => {
    expect(DEFAULT_LEADS_FORM).toMatchObject({
      purgeEnabled: false,
      wonRetentionDays: 90,
      staleDays: 365,
    })
  })
  it("eskirish chegarasi 30 dan; qabul qilingan 1 dan; maktab admini kalitlarida purgeEnabled yo'q", async () => {
    const { LEADS_KEYS, LEADS_OWN_KEYS, validateLeadsSettings } = await import('./leadsSettings')
    const e = validateLeadsSettings(
      { ...DEFAULT_LEADS_FORM, staleDays: 29, wonRetentionDays: 0 },
      t,
    )
    expect(e.staleDays).toContain('"min":30')
    expect(e.wonRetentionDays).toContain('"min":1')
    expect(
      validateLeadsSettings({ ...DEFAULT_LEADS_FORM, staleDays: 30 }, t).staleDays,
    ).toBeUndefined()
    expect(LEADS_KEYS).toContain('purgeEnabled')
    expect(LEADS_OWN_KEYS).not.toContain('purgeEnabled')
    expect(LEADS_OWN_KEYS).not.toContain('enabled')
    expect(LEADS_OWN_KEYS).toContain('staleDays')
  })
})
