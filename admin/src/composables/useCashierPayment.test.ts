import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { ApiError } from '@/api/errors'
import type { CashResult, FinanceStudentHit } from '@/api/finance.api'
import { useCashierPayment } from './useCashierPayment'

const createPayment = vi.fn()
vi.mock('@/api/finance.api', () => ({
  financeApi: { createPayment: (...a: unknown[]) => createPayment(...a) },
}))

const student = (over: Partial<FinanceStudentHit> = {}): FinanceStudentHit => ({
  studentId: 'st1',
  fullName: 'Karimov Jasur',
  className: '5-A',
  balance: 3_500_000,
  activeContract: { id: 'c1', number: '2026-0142', monthlyAmount: 3_500_000, discountPercent: 0 },
  ...over,
})

const okResult = (over: Partial<CashResult> = {}): CashResult =>
  ({
    id: 'e1',
    studentId: 'st1',
    type: 'payment',
    amount: -3_500_000,
    method: 'cash',
    receiptNo: '2026-000319',
    balance: 0,
    ...over,
  }) as CashResult

const networkError = () => new ApiError('NETWORK', 'timeout', 0)
const serverError = () => new ApiError('INTERNAL', 'boom', 500)
const duplicateError = () =>
  new ApiError('PROBABLE_DUPLICATE', 'Ehtimol takror', 409, [
    { path: 'entryId', message: 'e0' },
    { path: 'receiptNo', message: '2026-000318' },
    { path: 'createdAt', message: '2026-12-07T05:38:00.000Z' },
  ])

function ready() {
  const onPaid = vi.fn()
  const p = useCashierPayment({ onPaid })
  p.selectStudent(student())
  p.amount.value = 3_500_000
  return { p, onPaid }
}

beforeEach(() => {
  createPayment.mockReset()
})

describe('useCashierPayment: tanlash va tekshiruv', () => {
  it('shartnomasiz o`quvchi tanlanmaydi', () => {
    const p = useCashierPayment()
    p.selectStudent(student({ activeContract: null }))
    expect(p.student.value).toBeNull()
  })

  it('summa 0, kasr, 100 mln dan katta bo`lsa yuborilmaydi', async () => {
    const { p } = ready()
    for (const bad of [0, -5, 1.5, 100_000_001, null]) {
      p.amount.value = bad
      expect(p.canSubmit.value).toBe(false)
      expect(await p.submit()).toBe(false)
    }
    expect(createPayment).not.toHaveBeenCalled()
    p.amount.value = 100_000_000
    expect(p.canSubmit.value).toBe(true)
  })

  it('qabul qilinadigan summadan keyingi qoldiq hisoblanadi', () => {
    const { p } = ready()
    p.amount.value = 1_000_000
    expect(p.balanceAfter.value).toBe(2_500_000)
    p.amount.value = 4_000_000
    expect(p.balanceAfter.value).toBe(-500_000)
  })
})

describe('useCashierPayment: muvaffaqiyat', () => {
  it('to`g`ri tanani yuboradi (confirmDuplicate yo`q, bo`sh izoh yo`q) va banner ma`lumotini qaytaradi', async () => {
    const { p, onPaid } = ready()
    createPayment.mockResolvedValue(okResult())
    expect(await p.submit()).toBe(true)
    const body = createPayment.mock.calls[0]![0]
    expect(body).toEqual({
      studentId: 'st1',
      amount: 3_500_000,
      method: 'cash',
      idempotencyKey: expect.stringMatching(/^[0-9a-f-]{36}$/),
    })
    expect('confirmDuplicate' in body).toBe(false)
    expect('note' in body).toBe(false)
    expect(p.received.value).toMatchObject({
      entryId: 'e1',
      receiptNo: '2026-000319',
      amount: 3_500_000,
      studentName: 'Karimov Jasur',
      balance: 0,
    })
    expect(onPaid).toHaveBeenCalledOnce()
    // forma keyingi o`quvchi uchun tozalandi
    expect(p.student.value).toBeNull()
    expect(p.amount.value).toBeNull()
  })

  it('izoh kesilib yuboriladi', async () => {
    const { p } = ready()
    createPayment.mockResolvedValue(okResult())
    p.note.value = '  dekabr uchun  '
    await p.submit()
    expect(createPayment.mock.calls[0]![0].note).toBe('dekabr uchun')
  })

  it('muvaffaqiyatdan keyin KEYINGI to`lov yangi kalit bilan ketadi', async () => {
    const { p } = ready()
    createPayment.mockResolvedValue(okResult())
    await p.submit()
    const k1 = createPayment.mock.calls[0]![0].idempotencyKey
    // xuddi shu o`quvchi, summa va usul bilan yana to`lov: yangi to`lov = yangi kalit
    p.selectStudent(student())
    p.amount.value = 3_500_000
    await p.submit()
    const k2 = createPayment.mock.calls[1]![0].idempotencyKey
    expect(k2).not.toBe(k1)
  })
})

describe('useCashierPayment: ikki marta bosish', () => {
  it('yuborilayotganda ikkinchi bosish yangi so`rov yaratmaydi', async () => {
    const { p } = ready()
    let resolve!: (v: CashResult) => void
    createPayment.mockImplementation(() => new Promise<CashResult>((r) => (resolve = r)))
    const first = p.submit()
    const second = p.submit()
    const third = p.submit(true)
    expect(p.submitting.value).toBe(true)
    expect(p.canSubmit.value).toBe(false)
    expect(await second).toBe(false)
    expect(await third).toBe(false)
    expect(createPayment).toHaveBeenCalledTimes(1)
    resolve(okResult())
    expect(await first).toBe(true)
    expect(p.submitting.value).toBe(false)
    expect(createPayment).toHaveBeenCalledTimes(1)
  })
})

describe('useCashierPayment: tarmoq xatosi / 5xx → qayta yuborish SHU kalit bilan', () => {
  it.each([
    ['tarmoq/timeout', networkError],
    ['5xx', serverError],
  ])('%s', async (_n, makeErr) => {
    const { p, onPaid } = ready()
    createPayment.mockRejectedValueOnce(makeErr()).mockResolvedValueOnce(okResult())
    expect(await p.submit()).toBe(false)
    expect(p.error.value).toBeInstanceOf(ApiError)
    expect(p.retryable.value).toBe(true)
    // forma saqlanib qoldi (o`quvchi va summa yo`qolmadi)
    expect(p.student.value?.studentId).toBe('st1')
    expect(p.amount.value).toBe(3_500_000)
    expect(onPaid).not.toHaveBeenCalled()

    expect(await p.submit()).toBe(true)
    const [a, b] = createPayment.mock.calls.map((c) => c[0])
    expect(b.idempotencyKey).toBe(a.idempotencyKey)
    expect(p.error.value).toBeNull()
  })

  it('4xx (masalan 403) qayta urinish emas, lekin kalit baribir saqlanadi', async () => {
    const { p } = ready()
    createPayment
      .mockRejectedValueOnce(new ApiError('FORBIDDEN', 'Kassa kuni yopilgan', 403))
      .mockResolvedValueOnce(okResult())
    await p.submit()
    expect(p.retryable.value).toBe(false)
    await p.submit()
    expect(createPayment.mock.calls[1]![0].idempotencyKey).toBe(
      createPayment.mock.calls[0]![0].idempotencyKey,
    )
  })

  it('xatodan keyin summa o`zgarsa yangi kalit', async () => {
    const { p } = ready()
    createPayment.mockRejectedValueOnce(networkError()).mockResolvedValueOnce(okResult())
    await p.submit()
    p.amount.value = 3_000_000
    await nextTick()
    expect(p.error.value).toBeNull()
    await p.submit()
    expect(createPayment.mock.calls[1]![0].idempotencyKey).not.toBe(
      createPayment.mock.calls[0]![0].idempotencyKey,
    )
  })

  it('usul yoki o`quvchi o`zgarsa ham yangi kalit', async () => {
    const { p } = ready()
    createPayment.mockImplementation(() => Promise.reject(networkError()))
    await p.submit()
    p.method.value = 'bank'
    await p.submit()
    const prevAmount = p.amount.value
    p.selectStudent(student({ studentId: 'st2' }))
    p.amount.value = prevAmount
    await p.submit()
    const keys = createPayment.mock.calls.map((c) => c[0].idempotencyKey)
    expect(new Set(keys).size).toBe(3)
  })

  it('boshqa o`quvchi tanlansa summa va izoh tozalanadi, shu o`quvchi qayta tanlansa saqlanadi', () => {
    const { p } = ready()
    p.note.value = 'dekabr'
    const prev = p.amount.value
    p.selectStudent(student())
    expect(p.amount.value).toBe(prev)
    p.selectStudent(student({ studentId: 'st2' }))
    expect(p.amount.value).toBeNull()
    expect(p.note.value).toBe('')
    p.amount.value = 1000
    p.selectStudent(null)
    expect(p.amount.value).toBeNull()
  })
})

describe('useCashierPayment: PROBABLE_DUPLICATE', () => {
  it('ogohlantirish chiqadi, to`lov qayd etilmaydi', async () => {
    const { p, onPaid } = ready()
    createPayment.mockRejectedValueOnce(duplicateError())
    expect(await p.submit()).toBe(false)
    expect(p.duplicate.value).toEqual({
      receiptNo: '2026-000318',
      createdAt: '2026-12-07T05:38:00.000Z',
    })
    expect(p.error.value).toBeNull()
    expect(p.received.value).toBeNull()
    expect(onPaid).not.toHaveBeenCalled()
  })

  it('"Baribir qabul qilish" = SHU kalit + confirmDuplicate:true', async () => {
    const { p } = ready()
    createPayment.mockRejectedValueOnce(duplicateError()).mockResolvedValueOnce(okResult())
    await p.submit()
    expect(await p.submit(true)).toBe(true)
    const [first, second] = createPayment.mock.calls.map((c) => c[0])
    expect(second.idempotencyKey).toBe(first.idempotencyKey)
    expect(second.confirmDuplicate).toBe(true)
    expect('confirmDuplicate' in first).toBe(false)
    expect(p.duplicate.value).toBeNull()
    expect(p.received.value?.receiptNo).toBe('2026-000319')
  })

  it('bekor qilish ogohlantirishni yopadi; summa o`zgarsa ham yopiladi', async () => {
    const { p } = ready()
    createPayment.mockImplementation(() => Promise.reject(duplicateError()))
    await p.submit()
    p.dismissDuplicate()
    expect(p.duplicate.value).toBeNull()
    await p.submit()
    expect(p.duplicate.value).not.toBeNull()
    p.amount.value = 3_000_000
    await nextTick()
    expect(p.duplicate.value).toBeNull()
  })
})
