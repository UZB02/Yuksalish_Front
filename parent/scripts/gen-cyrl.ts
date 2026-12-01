// uz-Latn.json -> uz-Cyrl.json (transliteratsiya). Ishga tushirish: npm run i18n:cyrl
import { readFileSync, writeFileSync } from 'node:fs'
import { translitTree } from '../src/lib/translit.ts'

const src = new URL('../src/locales/uz-Latn.json', import.meta.url)
const dst = new URL('../src/locales/uz-Cyrl.json', import.meta.url)
const latn = JSON.parse(readFileSync(src, 'utf8'))
const out = translitTree(latn)
// qo'lda belgilanadigan joylar: brend nomi va ikki harfli hafta kunlari qisqartmasi
out.app = latn.app
out.weekdaysShort = ['Ду', 'Се', 'Чо', 'Па', 'Жу', 'Ша', 'Як']
writeFileSync(dst, JSON.stringify(out, null, 2) + '\n')
console.log('uz-Cyrl.json yangilandi')
