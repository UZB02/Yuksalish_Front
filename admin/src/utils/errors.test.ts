import { describe, expect, it, vi } from 'vitest'
import { ApiError, toApiError } from '@/api/errors'
import { applyServerErrors, detailedErrorMessage, errorMessage } from './errors'

describe('detailedErrorMessage', () => {
  const t = (k: string) => (k === 'errors.codes.VALIDATION_ERROR' ? 'Umumiy' : k)
  it('400: details xabarlari (takrorsiz) umumiy matn o`rniga', () => {
    const e = new ApiError('VALIDATION_ERROR', 'Matematika: fayl testi to`liq emas', 400, [
      { path: 'fileTest', message: 'A varianti: fayl yuklanmagan' },
      { path: 'fileTest', message: 'A varianti: fayl yuklanmagan' },
      { path: 'fileTest', message: 'B varianti: kalit bo`sh' },
    ])
    expect(detailedErrorMessage(e, t)).toBe('A varianti: fayl yuklanmagan\nB varianti: kalit bo`sh')
  })
  it('409: details yo`q bo`lsa server xabari; boshqa kodlarda umumiy tarjima', () => {
    expect(detailedErrorMessage(new ApiError('CONFLICT', 'Bekor qilingan imtihon', 409), t)).toBe(
      'Bekor qilingan imtihon',
    )
    expect(detailedErrorMessage(new ApiError('VALIDATION_ERROR', 'Request failed', 400), t)).toBe(
      'Umumiy',
    )
    expect(detailedErrorMessage(new ApiError('FORBIDDEN', 'x', 403), t)).toBe(
      errorMessage(new ApiError('FORBIDDEN', 'x', 403), t),
    )
  })
})

describe('applyServerErrors', () => {
  it("details ni maydonlarga bog'laydi", () => {
    const setErrors = vi.fn()
    const err = new ApiError('VALIDATION_ERROR', 'x', 400, [
      { path: 'body.slug', message: 'Band' },
      { path: 'unknown', message: 'ignored' },
    ])
    expect(applyServerErrors(err, setErrors, ['name', 'slug'])).toBe(true)
    expect(setErrors).toHaveBeenCalledWith({ slug: 'Band' })
  })

  it("details bo'lmasa false qaytaradi", () => {
    const setErrors = vi.fn()
    expect(applyServerErrors(new ApiError('CONFLICT', 'x', 409), setErrors, ['slug'])).toBe(false)
    expect(setErrors).not.toHaveBeenCalled()
  })
})

describe('errorMessage / toApiError', () => {
  const t = (k: string) => (k === 'errors.codes.FORBIDDEN' ? "Ruxsat yo'q" : k)

  it("kod bo'yicha o'zbekcha xabar beradi", () => {
    expect(errorMessage(new ApiError('FORBIDDEN', 'x', 403), t)).toBe("Ruxsat yo'q")
  })
  it("noma'lum kodda umumiy xabar", () => {
    expect(errorMessage(new Error('x'), t)).toBe('errors.unknown')
  })
  it("javobsiz xato NETWORK bo'ladi", () => {
    expect(toApiError(new Error('Network Error')).code).toBe('NETWORK')
  })
  it("shartnomasiz javobda status bo'yicha kod tanlanadi", () => {
    const e = toApiError({ response: { status: 429, data: undefined }, message: 'x' })
    expect(e.code).toBe('RATE_LIMITED')
  })
})
