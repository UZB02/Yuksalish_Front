/**
 * O'zbek lotin -> kirill transliteratsiyasi (matnlar uchun; ism/familiya ma'lumotlari tegilmaydi).
 * Qoidalar: sh->ш, ch->ч, o'->ў, g'->ғ, ng->нг, yo/yu/ya->ё/ю/я, e so'z boshida->э, ts->ц, tutuq ->ъ.
 * `{param}` va `{'{'}` kabi vue-i18n bo'laklari o'zgartirilmaydi.
 */

const APOS = "['`\u2018\u2019\u02BB\u02BC\u02B9]"
const VOWELS = 'aeiouAEIOU\u0430\u0435\u0438\u043E\u0443\u045E\u044D'

const MAP: Record<string, string> = {
  a: 'а',
  b: 'б',
  d: 'д',
  f: 'ф',
  g: 'г',
  h: 'ҳ',
  i: 'и',
  j: 'ж',
  k: 'к',
  l: 'л',
  m: 'м',
  n: 'н',
  o: 'о',
  p: 'п',
  q: 'қ',
  r: 'р',
  s: 'с',
  t: 'т',
  u: 'у',
  v: 'в',
  x: 'х',
  y: 'й',
  z: 'з',
  e: 'е',
  c: 'к',
  w: 'в',
}

function caseLike(src: string, out: string): string {
  const first = src[0]
  const isUpper = first !== first.toLowerCase()
  if (!isUpper) return out
  const allUpper = src.length > 1 && src === src.toUpperCase()
  return allUpper ? out.toUpperCase() : out[0].toUpperCase() + out.slice(1)
}

function word(w: string): string {
  const s = w.replace(new RegExp(APOS, 'g'), "'")
  let out = ''
  let i = 0
  while (i < s.length) {
    const rest = s.slice(i).toLowerCase()
    const ch = s[i]
    const two = rest.slice(0, 2)
    const next = s[i + 1]
    const prevOut = out.slice(-1)

    if (rest.startsWith("o'")) {
      out += caseLike(ch, 'ў')
      i += 2
      continue
    }
    if (rest.startsWith("g'")) {
      out += caseLike(ch, 'ғ')
      i += 2
      continue
    }
    if (two === 'sh') {
      out += caseLike(s.slice(i, i + 2), 'ш')
      i += 2
      continue
    }
    if (two === 'ch') {
      out += caseLike(s.slice(i, i + 2), 'ч')
      i += 2
      continue
    }
    if (two === 'ts') {
      out += caseLike(s.slice(i, i + 2), 'ц')
      i += 2
      continue
    }
    if (two === 'yo') {
      // yo' -> йў ("yo'l"), aks holda ё
      if (rest[2] === "'") {
        out += caseLike(ch, 'й') + 'ў'
        i += 3
        continue
      }
      out += caseLike(s.slice(i, i + 2), 'ё')
      i += 2
      continue
    }
    if (two === 'yu') {
      out += caseLike(s.slice(i, i + 2), 'ю')
      i += 2
      continue
    }
    if (two === 'ya') {
      out += caseLike(s.slice(i, i + 2), 'я')
      i += 2
      continue
    }
    if (two === 'ye') {
      out += caseLike(s.slice(i, i + 2), 'е')
      i += 2
      continue
    }
    if (ch === "'") {
      // tutuq belgisi: unlidan keyin (a'zo, ta'lim) -> ъ
      if (prevOut && VOWELS.includes(prevOut.toLowerCase()) && next && /\p{L}/u.test(next)) out += 'ъ'
      i += 1
      continue
    }
    const lower = ch.toLowerCase()
    if (lower === 'e' && i === 0) {
      out += caseLike(ch, 'э')
      i += 1
      continue
    }
    const m = MAP[lower]
    if (m) {
      out += ch === lower ? m : m.toUpperCase()
    } else {
      out += ch
    }
    i += 1
  }
  return out
}

/** Bitta qator: `{...}` bo'laklarini saqlab, qolganini so'zma-so'z o'giradi */
export function toCyrillic(text: string): string {
  return text
    .split(/(\{[^}]*\}|@:[\w.]+|\|)/)
    .map((part, idx) =>
      idx % 2 === 1 ? part : part.replace(/[\p{L}'`\u2018\u2019\u02BB\u02BC]+/gu, (w) => word(w)),
    )
    .join('')
}

/** Ichma-ich JSON ob'ektning barcha qator qiymatlarini o'giradi */
export function translitTree<T>(node: T): T {
  if (typeof node === 'string') return toCyrillic(node) as T
  if (Array.isArray(node)) return node.map((n) => translitTree(n)) as T
  if (node && typeof node === 'object') {
    return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, translitTree(v)])) as T
  }
  return node
}
