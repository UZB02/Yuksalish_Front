import { ref, watch } from 'vue'

/**
 * UUID v4. `crypto.randomUUID` faqat xavfsiz kontekstda (https/localhost) bor; yo'q bo'lsa
 * `crypto.getRandomValues` bilan yig'iladi. Ikkalasi ham yo'q bo'lsa (juda eski muhit) Math.random.
 */
export function uuidV4(): string {
  const c = (globalThis as { crypto?: Crypto }).crypto
  if (c && typeof c.randomUUID === 'function') return c.randomUUID()
  const b = new Uint8Array(16)
  if (c && typeof c.getRandomValues === 'function') c.getRandomValues(b)
  else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256)
  b[6] = (b[6]! & 0x0f) | 0x40 // versiya 4
  b[8] = (b[8]! & 0x3f) | 0x80 // variant 10xx
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

/**
 * Pul yozadigan forma uchun BITTA takrorlanmas kalit (Idempotency-Key = body.idempotencyKey).
 * Kalit faqat ikki holatda yangilanadi:
 *  1) `rotate()` - muvaffaqiyatdan keyin (chaqiruvchi chaqiradi);
 *  2) `fingerprint()` qiymati o'zgarganda (masalan `studentId|amount|method`).
 * Tarmoq xatosi, timeout, 5xx va boshqa xatolardan keyin kalit O'ZGARMAYDI: qayta yuborish
 * o'sha kalit bilan, server ikkinchi to'lov yaratmaydi.
 */
export function useIdempotencyKey(fingerprint: () => string) {
  const key = ref(uuidV4())
  function rotate() {
    key.value = uuidV4()
  }
  // sync: o'zgarish bilan keyingi yuborish orasida eski kalit qolib ketmasin
  watch(fingerprint, rotate, { flush: 'sync' })
  return { key, rotate }
}
