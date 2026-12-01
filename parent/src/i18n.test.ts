import { describe, expect, it } from 'vitest'
import uzLatn from './locales/uz-Latn.json'
import uzCyrl from './locales/uz-Cyrl.json'
import ru from './locales/ru.json'
import { toCyrillic, translitTree } from './lib/translit'

function keys(o: unknown, p = ''): string[] {
  if (Array.isArray(o)) return o.flatMap((v, i) => keys(v, `${p}[${i}]`))
  if (o && typeof o === 'object')
    return Object.entries(o).flatMap(([k, v]) => keys(v, p ? `${p}.${k}` : k))
  return [p]
}
const params = (s: string) =>
  [...s.matchAll(/\{(\w+)\}/g)]
    .map((m) => m[1])
    .sort()
    .join(',')
function flat(o: unknown, p = ''): Record<string, string> {
  if (Array.isArray(o)) return Object.assign({}, ...o.map((v, i) => flat(v, `${p}[${i}]`)))
  if (o && typeof o === 'object')
    return Object.assign({}, ...Object.entries(o).map(([k, v]) => flat(v, p ? `${p}.${k}` : k)))
  return { [p]: String(o) }
}

describe('i18n', () => {
  const base = keys(uzLatn).sort()
  it('uz-Cyrl kalitlari lotin bilan bir xil', () => expect(keys(uzCyrl).sort()).toEqual(base))
  it('ru kalitlari lotin bilan bir xil', () => expect(keys(ru).sort()).toEqual(base))
  it('{param} nomlari 3 tilda bir xil', () => {
    const l = flat(uzLatn)
    const c = flat(uzCyrl)
    const r = flat(ru)
    for (const k of Object.keys(l)) {
      expect(params(c[k]), k).toBe(params(l[k]))
      expect(params(r[k]), k).toBe(params(l[k]))
    }
  })
  it('uz-Cyrl fayli lotin matndan yaratilgan (eskirmagan)', () => {
    const fresh = translitTree(uzLatn) as Record<string, unknown>
    fresh.app = uzLatn.app
    fresh.weekdaysShort = uzCyrl.weekdaysShort
    expect(uzCyrl).toEqual(fresh)
  })
  it('kirill matnda lotin harflari qolmaydi (brend nomidan tashqari)', () => {
    for (const [k, v] of Object.entries(flat(uzCyrl))) {
      if (k === 'app.name') continue
      expect(v.replace(/\{\w+\}/g, ''), k).not.toMatch(/[A-Za-z]/)
    }
    expect(toCyrillic('Bosh')).toBe('Бош')
  })
})
