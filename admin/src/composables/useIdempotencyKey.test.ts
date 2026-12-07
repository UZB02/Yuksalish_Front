import { afterEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { useIdempotencyKey, uuidV4 } from './useIdempotencyKey'

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

afterEach(() => vi.unstubAllGlobals())

describe('uuidV4', () => {
  it('crypto.randomUUID bor bo`lsa shuni ishlatadi', () => {
    vi.stubGlobal('crypto', { randomUUID: () => '11111111-1111-4111-8111-111111111111' })
    expect(uuidV4()).toBe('11111111-1111-4111-8111-111111111111')
  })
  it('randomUUID yo`q bo`lsa getRandomValues bilan to`g`ri v4 yig`adi', () => {
    vi.stubGlobal('crypto', {
      getRandomValues: (a: Uint8Array) => {
        a.fill(0xff)
        return a
      },
    })
    const id = uuidV4()
    expect(id).toMatch(UUID_V4)
    expect(id).toBe('ffffffff-ffff-4fff-bfff-ffffffffffff')
  })
  it('har chaqiruvda har xil (fallback)', () => {
    let state = 12345
    vi.stubGlobal('crypto', {
      getRandomValues: (a: Uint8Array) => {
        for (let i = 0; i < a.length; i++) {
          state = (Math.imul(state, 1103515245) + 12345) >>> 0
          a[i] = (state >>> 16) & 255
        }
        return a
      },
    })
    const ids = new Set(Array.from({ length: 50 }, () => uuidV4()))
    expect(ids.size).toBe(50)
    for (const id of ids) expect(id).toMatch(UUID_V4)
  })
  it('crypto umuman yo`q bo`lsa ham v4 qaytaradi', () => {
    vi.stubGlobal('crypto', undefined)
    expect(uuidV4()).toMatch(UUID_V4)
  })
})

describe('useIdempotencyKey', () => {
  function setup() {
    const studentId = ref('s1')
    const amount = ref<number | null>(1000)
    const method = ref('cash')
    const note = ref('')
    const k = useIdempotencyKey(() => `${studentId.value}|${amount.value}|${method.value}`)
    return { studentId, amount, method, note, ...k }
  }

  it('forma uchun bitta kalit: qayta o`qilganda o`zgarmaydi (qayta yuborish shu kalit bilan)', () => {
    const { key } = setup()
    const first = key.value
    expect(first).toMatch(UUID_V4)
    expect(key.value).toBe(first)
  })
  it('o`quvchi, summa yoki usul o`zgarsa yangi kalit', () => {
    const s = setup()
    const k0 = s.key.value
    s.studentId.value = 's2'
    const k1 = s.key.value
    expect(k1).not.toBe(k0)
    s.amount.value = 2000
    const k2 = s.key.value
    expect(k2).not.toBe(k1)
    s.method.value = 'bank'
    expect(s.key.value).not.toBe(k2)
  })
  it('izoh o`zgarsa kalit o`zgarmaydi', () => {
    const s = setup()
    const k0 = s.key.value
    s.note.value = 'dekabr uchun'
    expect(s.key.value).toBe(k0)
  })
  it('muvaffaqiyatdan keyin rotate() yangi kalit beradi', () => {
    const s = setup()
    const k0 = s.key.value
    s.rotate()
    expect(s.key.value).not.toBe(k0)
  })
  it('bir xil qiymatni qayta o`rnatish kalitni almashtirmaydi', () => {
    const s = setup()
    const k0 = s.key.value
    s.amount.value = 1000
    s.studentId.value = 's1'
    expect(s.key.value).toBe(k0)
  })
})
