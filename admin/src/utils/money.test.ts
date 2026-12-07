import { describe, expect, it } from 'vitest'
import {
  MAX_PAYMENT_SOM,
  formatSignedSom,
  formatSom,
  groupDigits,
  normalizeDigits,
  parsePastedSom,
  validateSom,
} from './money'

describe('formatSom / groupDigits', () => {
  it('mingliklar bo`shliq bilan', () => {
    expect(groupDigits('3500000')).toBe('3 500 000')
    expect(groupDigits('999')).toBe('999')
    expect(groupDigits('1000')).toBe('1 000')
    expect(formatSom(3_500_000)).toBe('3 500 000')
    expect(formatSom(0)).toBe('0')
    expect(formatSom(-350_000)).toBe('−350 000')
  })
  it('ishorali', () => {
    expect(formatSignedSom(5000)).toBe('+5 000')
    expect(formatSignedSom(-5000)).toBe('−5 000')
    expect(formatSignedSom(0)).toBe('0')
  })
})

describe('parsePastedSom', () => {
  it.each([
    ['3.500.000', '3500000'],
    ['3,500,000', '3500000'],
    ['3,500,000 so`m', '3500000'],
    ["3 500 000 so'm", '3500000'],
    ['3 500 000', '3500000'],
    ['  1500000  ', '1500000'],
    ['3500000 UZS', '3500000'],
    ['3 500 000 сум', '3500000'],
    ['3500.00', '3500'],
    ['3 500,00', '3500'],
  ])('%s -> %s', (text, digits) => {
    expect(parsePastedSom(text)).toEqual({ digits, issue: null })
  })
  it('manfiy rad etiladi', () => {
    expect(parsePastedSom('-5000').issue).toBe('negative')
    expect(parsePastedSom('−5 000').issue).toBe('negative')
    expect(parsePastedSom('(5000)').issue).toBe('negative')
  })
  it('kasr (0 dan farqli) jimgina kesilmaydi: rad etiladi', () => {
    expect(parsePastedSom('3500.50').issue).toBe('fraction')
    expect(parsePastedSom('1,5').issue).toBe('fraction')
    expect(parsePastedSom('3.500.000,75').issue).toBe('fraction')
  })
  it('bo`sh yoki raqamsiz', () => {
    expect(parsePastedSom('').issue).toBe('empty')
    expect(parsePastedSom('abc').issue).toBe('empty')
  })
})

describe('normalizeDigits / validateSom', () => {
  it('bosh nollar olinadi, uzunlik cheklanadi', () => {
    expect(normalizeDigits('007')).toBe('7')
    expect(normalizeDigits('000')).toBe('0')
    expect(normalizeDigits('1234567890123456789')).toHaveLength(15)
  })
  it('1..max', () => {
    expect(validateSom(null)).toBe('int')
    expect(validateSom(1.5)).toBe('int')
    expect(validateSom(0)).toBe('min')
    expect(validateSom(-5)).toBe('min')
    expect(validateSom(1)).toBeNull()
    expect(validateSom(MAX_PAYMENT_SOM)).toBeNull()
    expect(validateSom(MAX_PAYMENT_SOM + 1)).toBe('max')
    expect(validateSom(0, MAX_PAYMENT_SOM, 0)).toBeNull()
    expect(validateSom(500, 400)).toBe('max')
  })
})
