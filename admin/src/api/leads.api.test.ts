import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios'
import { http } from './http'
import { leadsApi } from './leads.api'
import { toApiError } from './errors'

interface Seen {
  method?: string
  url?: string
  params?: Record<string, unknown>
  body?: unknown
  headers?: Record<string, unknown>
}
function mock(data: unknown = { success: true, data: {} }, status = 200): Seen {
  const seen: Seen = {}
  http.defaults.adapter = (async (config: InternalAxiosRequestConfig) => {
    seen.method = config.method
    seen.url = config.url
    seen.params = config.params
    seen.headers = config.headers as unknown as Record<string, unknown>
    seen.body = config.data
      ? typeof config.data === 'string'
        ? JSON.parse(config.data)
        : config.data
      : undefined
    if (status >= 400) {
      throw { response: { status, data, config }, config, isAxiosError: true }
    }
    return { status, statusText: 'OK', headers: {}, config, data }
  }) as AxiosAdapter
  return seen
}

describe('leadsApi', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('board va duplicates: yo`l va bo`sh parametrlar tozalanadi', async () => {
    let s = mock()
    await leadsApi.board({ q: '', source: 'call' })
    expect(s.url).toBe('/leads/board')
    expect(s.params).toEqual({ source: 'call' })
    s = mock()
    await leadsApi.duplicates('+998901234567', 'Aziza')
    expect(s.url).toBe('/leads/duplicates')
    expect(s.params).toEqual({ phone: '+998901234567', childName: 'Aziza' })
  })

  it('stage: PATCH tanasi expectedStage bilan', async () => {
    const s = mock()
    await leadsApi.changeStage('l1', { stage: 'contacted', expectedStage: 'new' })
    expect(s.method).toBe('patch')
    expect(s.url).toBe('/leads/l1/stage')
    expect(s.body).toEqual({ stage: 'contacted', expectedStage: 'new' })
  })

  it('vazifalar: complete va my', async () => {
    let s = mock()
    await leadsApi.completeTask('t1', { result: 'ok', outcome: 'answered' })
    expect(s.url).toBe('/lead-tasks/t1/complete')
    expect(s.method).toBe('post')
    s = mock()
    await leadsApi.myTasks('today')
    expect(s.url).toBe('/lead-tasks/my')
    expect(s.params).toEqual({ bucket: 'today' })
    s = mock()
    await leadsApi.cancelTask('l1', 't1')
    expect(s.method).toBe('delete')
    expect(s.url).toBe('/leads/l1/tasks/t1')
  })

  it('409 xatosida server data (takrorlar, joriy bosqich) ApiError.data da', async () => {
    mock(
      {
        success: false,
        error: { code: 'CONFLICT', message: 'x', data: { currentStage: 'visit' } },
      },
      409,
    )
    try {
      await leadsApi.changeStage('l1', { stage: 'offer', expectedStage: 'new' })
      expect.unreachable()
    } catch (e) {
      const err = toApiError(e)
      expect(err.status).toBe(409)
      expect(err.data).toEqual({ currentStage: 'visit' })
    }
  })

  it("L7: purgePreview (superadmin X-School-Id bilan), purge va import yo'llari", async () => {
    let s = mock({ success: true, data: { total: 3 } })
    expect(await leadsApi.purgePreview()).toEqual({ total: 3 })
    expect(s.url).toBe('/leads/purge-preview')
    expect(s.headers?.['X-School-Id']).toBeUndefined()
    s = mock({ success: true, data: { total: 1 } })
    await leadsApi.purgePreview('s9')
    expect(s.headers?.['X-School-Id']).toBe('s9')
    s = mock()
    await leadsApi.purge('l1', 'Aziza')
    expect([s.method, s.url, s.body]).toEqual(['post', '/leads/l1/purge', { confirmName: 'Aziza' }])
    s = mock()
    await leadsApi.importCommit('sess1', false)
    expect([s.method, s.url, s.body]).toEqual([
      'post',
      '/leads/import/sess1/commit',
      { skipDuplicates: false },
    ])
  })

  it("L7: import preview multipart fayl bilan 'file' maydoni", async () => {
    const s = mock({ success: true, data: { sessionId: 'x', counts: {}, rows: [] } })
    const res = await leadsApi.importPreview(new File(['x'], 'l.xlsx'))
    expect(s.url).toBe('/leads/import/preview')
    expect(s.method).toBe('post')
    expect(res.sessionId).toBe('x')
    expect((s.body as FormData).get('file')).toBeInstanceOf(File)
  })
})
