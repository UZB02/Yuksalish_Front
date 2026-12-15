import { describe, expect, it } from 'vitest'
import { assessmentPercent, documentsSummary, statusOfDoc, validateInterview } from './leads'

const defs = [{ key: 'a' }, { key: 'b' }, { key: 'c' }]

describe('documentsSummary', () => {
  it('olingan va jami: "kerak emas" jamidan chiqariladi', () => {
    expect(
      documentsSummary(defs, [
        { key: 'a', status: 'received' },
        { key: 'b', status: 'not_needed' },
      ]),
    ).toEqual({ received: 1, total: 2 })
  })
  it("sozlamada yo'q kalit sanalmaydi", () => {
    expect(documentsSummary(defs, [{ key: 'zzz', status: 'received' }])).toEqual({
      received: 0,
      total: 3,
    })
  })
  it('statusOfDoc: yozuv yo`q bo`lsa pending', () => {
    expect(statusOfDoc([{ key: 'a', status: 'received' }], 'b')).toBe('pending')
    expect(statusOfDoc([{ key: 'a', status: 'received' }], 'a')).toBe('received')
  })
})

describe('validateInterview', () => {
  const crit = [{ key: 'x' }, { key: 'y' }]
  it('hech narsa baholanmagan', () => {
    expect(validateInterview(crit, {})).toBe('none')
  })
  it('ba`zi mezonlar baholanmagan', () => {
    expect(validateInterview(crit, { x: 4 })).toBe('incomplete')
  })
  it('1..5 dan tashqari yoki kasr', () => {
    expect(validateInterview(crit, { x: 0, y: 3 })).toBe('range')
    expect(validateInterview(crit, { x: 6, y: 3 })).toBe('range')
    expect(validateInterview(crit, { x: 2.5, y: 3 })).toBe('range')
  })
  it("to'liq va to'g'ri", () => {
    expect(validateInterview(crit, { x: 1, y: 5 })).toBeNull()
  })
})

describe('assessmentPercent', () => {
  it('foiz yaxlitlanadi', () => {
    expect(assessmentPercent({ score: 41, maxScore: 45 })).toBe(91)
  })
  it('maxScore 0 bo`lsa null', () => {
    expect(assessmentPercent({ score: 0, maxScore: 0 })).toBeNull()
  })
})
