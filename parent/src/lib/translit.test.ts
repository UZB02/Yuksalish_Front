import { describe, expect, it } from 'vitest'
import { toCyrillic, translitTree } from './translit'

describe('translit', () => {
  it('asosiy harflar va digraflar', () => {
    expect(toCyrillic('shahar')).toBe('шаҳар')
    expect(toCyrillic('choy')).toBe('чой')
    expect(toCyrillic('Shoshilinch')).toBe('Шошилинч')
    expect(toCyrillic('SHAHAR')).toBe('ШАҲАР')
  })
  it("o' va g'", () => {
    expect(toCyrillic("o'quvchi")).toBe('ўқувчи')
    expect(toCyrillic("O'zbekiston")).toBe('Ўзбекистон')
    expect(toCyrillic("g'oya")).toBe('ғоя')
    expect(toCyrillic('o\u2018rtacha')).toBe('ўртача')
  })
  it('ng, yo/yu/ya, ye', () => {
    expect(toCyrillic('tong')).toBe('тонг')
    expect(toCyrillic('yonma-yon')).toBe('ёнма-ён')
    expect(toCyrillic('yuz')).toBe('юз')
    expect(toCyrillic('yaxshi')).toBe('яхши')
    expect(toCyrillic("yo'l")).toBe('йўл')
  })
  it("e so'z boshida -> э, boshqa joyda е", () => {
    expect(toCyrillic('eslatma')).toBe('эслатма')
    expect(toCyrillic('Ertaga')).toBe('Эртага')
    expect(toCyrillic('bekor')).toBe('бекор')
  })
  it('ts -> ц va tutuq belgisi', () => {
    expect(toCyrillic('sotsial')).toBe('социал')
    expect(toCyrillic("ta'lim")).toBe('таълим')
    expect(toCyrillic("a'zo")).toBe('аъзо')
    expect(toCyrillic("E'tibor")).toBe('Эътибор')
    expect(toCyrillic("A'lo")).toBe('Аъло')
  })
  it("raqam, tinish belgilari va {param} o'zgarmaydi", () => {
    expect(toCyrillic('{name}, 5 ta baho!')).toBe('{name}, 5 та баҳо!')
    expect(toCyrillic('{n} kun | {n} kun')).toBe('{n} кун | {n} кун')
    expect(toCyrillic('+998 90')).toBe('+998 90')
  })
  it("ichma-ich ob'ekt", () => {
    expect(translitTree({ a: { b: 'sinf' }, c: ['dars'] })).toEqual({
      a: { b: 'синф' },
      c: ['дарс'],
    })
  })
})
