import { describe, expect, it } from 'vitest'
import { addDays, num1, pctText, resolvePeriod } from './leadReport'

describe('resolvePeriod', () => {
  it('30 va 90 kun: bugun ham kiradi', () => {
    const base = { customFrom: '', customTo: '', today: '2026-12-15' }
    expect(resolvePeriod({ ...base, key: '30' })).toEqual({
      ok: true,
      from: '2026-11-16',
      to: '2026-12-15',
    })
    expect(resolvePeriod({ ...base, key: '90' })).toEqual({
      ok: true,
      from: '2026-09-17',
      to: '2026-12-15',
    })
  })
  it('o`quv yili: yil chegaralari; yil yo`q bo`lsa xato', () => {
    const base = { customFrom: '', customTo: '', today: '2026-12-15' }
    expect(
      resolvePeriod({
        ...base,
        key: 'year',
        year: { startDate: '2026-09-01T00:00:00Z', endDate: '2027-05-31' },
      }),
    ).toEqual({ ok: true, from: '2026-09-01', to: '2027-05-31' })
    expect(resolvePeriod({ ...base, key: 'year' })).toEqual({ ok: false, error: 'noYear' })
  })
  it('ixtiyoriy: bo`sh, teskari tartib, 2 yildan uzun', () => {
    const k = { key: 'custom' as const, today: '2026-12-15' }
    expect(resolvePeriod({ ...k, customFrom: '', customTo: '2026-12-01' })).toEqual({
      ok: false,
      error: 'required',
    })
    expect(resolvePeriod({ ...k, customFrom: '2026-12-02', customTo: '2026-12-01' })).toEqual({
      ok: false,
      error: 'order',
    })
    expect(resolvePeriod({ ...k, customFrom: '2024-01-01', customTo: '2026-12-01' })).toEqual({
      ok: false,
      error: 'tooLong',
    })
    expect(resolvePeriod({ ...k, customFrom: '2026-01-01', customTo: '2026-12-01' })).toEqual({
      ok: true,
      from: '2026-01-01',
      to: '2026-12-01',
    })
  })
})

describe('format', () => {
  it('addDays, pctText, num1', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(pctText(null)).toBe('—')
    expect(pctText(33.3)).toBe('33,3%')
    expect(num1(3.54)).toBe('3,5')
  })
})
