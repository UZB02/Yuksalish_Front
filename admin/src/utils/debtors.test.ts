import { describe, expect, it } from 'vitest'
import type { DebtorItem } from '@/api/finance.api'
import { debtorStatus, formatRate } from './debtors'

const d = (over: Partial<DebtorItem> = {}): DebtorItem => ({
  studentId: 's1',
  fullName: 'Aliyev Jasur',
  className: '7-B',
  classId: 'c1',
  studentStatus: 'active',
  payerName: null,
  balance: 1_650_000,
  overdue: 0,
  oldestOverduePeriod: null,
  ...over,
})
const TODAY = '2026-12-07'

describe('debtorStatus', () => {
  it('chiqib ketgan (transferred/graduated) — kechikkan bo`lsa ham birinchi', () => {
    expect(debtorStatus(d({ studentStatus: 'transferred', overdue: 5 }), TODAY)).toEqual({
      kind: 'inactive',
    })
    expect(debtorStatus(d({ studentStatus: 'graduated' }), TODAY)).toEqual({ kind: 'inactive' })
  })
  it('kechikkan: eng eski oy nomi bilan', () => {
    expect(debtorStatus(d({ overdue: 3_300_000, oldestOverduePeriod: '2026-09' }), TODAY)).toEqual({
      kind: 'overdue',
      month: 'sentabr',
    })
    expect(debtorStatus(d({ overdue: 1, oldestOverduePeriod: null }), TODAY)).toEqual({
      kind: 'overdue',
      month: '',
    })
  })
  it('joriy oy: dueDay bor -> kun, yo`q yoki noto`g`ri -> null', () => {
    expect(debtorStatus(d({ dueDay: 10 }), TODAY)).toEqual({
      kind: 'current',
      month: 'dekabr',
      dueDay: 10,
    })
    expect(debtorStatus(d(), TODAY)).toMatchObject({ dueDay: null })
    expect(debtorStatus(d({ dueDay: 0 }), TODAY)).toMatchObject({ dueDay: null })
  })
})

describe('formatRate', () => {
  it('null/undefined -> "—", son -> butun foiz', () => {
    expect(formatRate(null)).toBe('—')
    expect(formatRate(undefined)).toBe('—')
    expect(formatRate(86)).toBe('86%')
    expect(formatRate(0)).toBe('0%')
  })
})
