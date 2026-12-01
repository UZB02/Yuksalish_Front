import { describe, expect, it } from 'vitest'
import { isPhoneComplete, maskPhone, onlyLocalDigits, showPhone, toApiPhone } from './phone'
import { formatCode, isPasswordValid, validateActivate, validateLogin } from './validate'

describe('telefon maskasi', () => {
  it('raqamlarni XX XXX XX XX ga keltiradi', () => {
    expect(maskPhone('901234567')).toBe('90 123 45 67')
    expect(maskPhone('9012')).toBe('90 12')
  })
  it("+998 va begona belgilarni olib tashlaydi, 9 raqamda to'xtaydi", () => {
    expect(onlyLocalDigits('+998 90 123 45 67')).toBe('901234567')
    expect(onlyLocalDigits('90abc1234567899')).toBe('901234567')
  })
  it("to'liqlik va API formati", () => {
    expect(isPhoneComplete('90123456')).toBe(false)
    expect(toApiPhone('90 123 45 67')).toBe('+998901234567')
    expect(showPhone('+998901234567')).toBe('+998 90 123 45 67')
  })
})

describe('validatsiya', () => {
  it("kirish: bo'sh forma xato beradi", () => {
    expect(validateLogin({ phone: '', password: '' })).toEqual({
      phone: 'val.phone',
      password: 'val.required',
    })
    expect(validateLogin({ phone: '901234567', password: 'x' })).toEqual({})
  })
  it('taklif kodi formati', () => {
    expect(formatCode('ab12cd34')).toBe('AB12-CD34')
    expect(formatCode('ab-1')).toBe('AB1')
  })
  it('parol qoidasi', () => {
    expect(isPasswordValid('abcdefgh')).toBe(false)
    expect(isPasswordValid('12345678')).toBe(false)
    expect(isPasswordValid('abcd1234')).toBe(true)
  })
  it('faollashtirish: hamma maydon tekshiriladi', () => {
    const e = validateActivate({
      phone: '',
      code: '',
      fullName: '',
      relation: '',
      password: '',
      terms: false,
    })
    expect(Object.keys(e).sort()).toEqual([
      'code',
      'fullName',
      'password',
      'phone',
      'relation',
      'terms',
    ])
    expect(
      validateActivate({
        phone: '901234567',
        code: 'AB12-CD34',
        fullName: 'Ali Vali',
        relation: 'father',
        password: 'abcd1234',
        terms: true,
      }),
    ).toEqual({})
  })
})
