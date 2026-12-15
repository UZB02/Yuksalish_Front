import { describe, expect, it } from 'vitest'
import { ApiError } from '@/api/errors'
import { isPurgedConflict, leadErrorMessage } from './leads'

const t = (k: string) => (k === 'leads.purge.locked' ? 'LOCKED' : `T:${k}`)

describe('tozalangan lid xatosi (409)', () => {
  it("'Ma`lumot tozalangan' 409 tanilib, tushunarli xabar beriladi", () => {
    const e = new ApiError('CONFLICT', "Ma'lumot tozalangan", 409)
    expect(isPurgedConflict(e)).toBe(true)
    expect(leadErrorMessage(e, t)).toBe('LOCKED')
  })
  it("boshqa 409 va boshqa xatolar o'zgarmaydi", () => {
    const other = new ApiError('CONFLICT', "Lid bosqichi o'zgargan", 409)
    expect(isPurgedConflict(other)).toBe(false)
    expect(leadErrorMessage(other, t)).toBe("Lid bosqichi o'zgargan")
    expect(isPurgedConflict(new Error("Ma'lumot tozalangan"))).toBe(false)
  })
})
