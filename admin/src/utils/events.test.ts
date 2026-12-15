import { describe, expect, it } from 'vitest'
import {
  evDateTime,
  evTime,
  evWhen,
  fillPercent,
  isoToTashkentLocal,
  tashkentDate,
  tashkentToIso,
  totalCapacity,
} from './events'

describe('tadbir vaqtlari (Asia/Tashkent)', () => {
  it('UTC vaqt Toshkent soatida ko`rsatiladi', () => {
    expect(evTime('2026-12-21T05:00:00Z')).toBe('10:00')
    expect(evDateTime('2026-12-24T06:30:00Z')).toBe('24-dek · 11:30')
    expect(evWhen('2026-12-21T05:00:00Z', null)).toBe('21-dek, dushanba · 10:00')
    expect(evWhen('2026-12-24T06:30:00Z', '2026-12-24T07:15:00Z')).toBe(
      '24-dek, payshanba · 11:30–12:15',
    )
  })

  it('kun chegarasi: 23:30 UTC keyingi Toshkent kuni', () => {
    expect(evDateTime('2026-12-20T20:30:00Z')).toBe('21-dek · 01:30')
    expect(tashkentDate(new Date('2026-12-20T20:30:00Z'))).toBe('2026-12-21')
    expect(tashkentDate(new Date('2026-12-20T20:30:00Z'), 7)).toBe('2026-12-28')
  })

  it('datetime-local <-> ISO (+05:00) aylanishi', () => {
    expect(tashkentToIso('2026-12-21T10:00')).toBe('2026-12-21T05:00:00.000Z')
    expect(isoToTashkentLocal('2026-12-21T05:00:00.000Z')).toBe('2026-12-21T10:00')
    expect(tashkentToIso('')).toBeNull()
    expect(tashkentToIso('xato')).toBeNull()
  })

  it('sig`im va to`lish foizi', () => {
    const slots = [
      { at: 'a', capacity: 8, registeredCount: 2 },
      { at: 'b', capacity: 2, registeredCount: 2 },
    ]
    expect(totalCapacity({ capacity: null, slots })).toBe(10)
    expect(totalCapacity({ capacity: 40, slots: [] })).toBe(40)
    expect(totalCapacity({ capacity: null, slots: [] })).toBeNull()
    expect(fillPercent({ capacity: 40, slots: [], registeredCount: 34 })).toBe(85)
    expect(fillPercent({ capacity: null, slots: [], registeredCount: 5 })).toBeNull()
    expect(fillPercent({ capacity: 4, slots: [], registeredCount: 9 })).toBe(100)
  })
})
