import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, ApiError, getToken, refreshSession, setSessionLostHandler, setToken } from './http'

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const parent = {
  id: 'p1',
  fullName: 'A',
  phone: '+998901234567',
  locale: 'uz-Latn',
  telegramLinked: false,
}
const refreshOk = (token: string) =>
  json(200, { success: true, data: { accessToken: token, parent } })
const unauth = () => json(401, { success: false, error: { code: 'UNAUTHORIZED', message: 'x' } })

describe('http', () => {
  let lost = vi.fn()
  beforeEach(() => {
    setToken(null)
    lost = vi.fn()
    setSessionLostHandler(lost)
  })
  afterEach(() => vi.unstubAllGlobals())

  it("bir vaqtdagi refreshlar bitta so'rovga birlashadi", async () => {
    const f = vi.fn().mockResolvedValue(refreshOk('T1'))
    vi.stubGlobal('fetch', f)
    const [a, b, c] = await Promise.all([refreshSession(), refreshSession(), refreshSession()])
    expect(f).toHaveBeenCalledTimes(1)
    expect(a).toEqual(parent)
    expect(b).toBe(a)
    expect(c).toBe(a)
    expect(getToken()).toBe('T1')
    expect(f.mock.calls[0][1].credentials).toBe('include')
  })

  it("401 -> bitta refresh -> so'rov qayta yuboriladi", async () => {
    setToken('OLD')
    const f = vi.fn(async (url: string, init: RequestInit) => {
      if (url.endsWith('/parent-auth/refresh')) return refreshOk('NEW')
      const auth = (init.headers as Record<string, string>).Authorization
      return auth === 'Bearer NEW' ? json(200, { success: true, data: { ok: 1 } }) : unauth()
    })
    vi.stubGlobal('fetch', f)
    const [r1, r2] = await Promise.all([api('/parent/children'), api('/parent/me')])
    expect(r1).toEqual({ ok: 1 })
    expect(r2).toEqual({ ok: 1 })
    expect(f.mock.calls.filter((c) => String(c[0]).endsWith('/refresh')).length).toBe(1)
    expect(lost).not.toHaveBeenCalled()
  })

  it("refresh muvaffaqiyatsiz bo'lsa sessiya yo'qoladi", async () => {
    setToken('OLD')
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => unauth()),
    )
    await expect(api('/parent/children')).rejects.toBeInstanceOf(ApiError)
    expect(lost).toHaveBeenCalledTimes(1)
    expect(getToken()).toBeNull()
  })

  it("anonymous so'rovda 401 refresh urinmaydi", async () => {
    const f = vi.fn().mockResolvedValue(unauth())
    vi.stubGlobal('fetch', f)
    await expect(
      api('/parent-auth/login', { method: 'POST', body: {}, anonymous: true }),
    ).rejects.toMatchObject({ status: 401 })
    expect(f).toHaveBeenCalledTimes(1)
    expect(lost).not.toHaveBeenCalled()
  })

  it('xato javobi ApiError ga aylanadi', async () => {
    setToken('T')
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          json(404, { success: false, error: { code: 'NOT_FOUND', message: 'Topilmadi' } }),
        ),
    )
    await expect(api('/parent/children/x/grades')).rejects.toMatchObject({
      status: 404,
      code: 'NOT_FOUND',
    })
  })
})
