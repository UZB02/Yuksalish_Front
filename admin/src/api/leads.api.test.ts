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
}
function mock(data: unknown = { success: true, data: {} }, status = 200): Seen {
  const seen: Seen = {}
  http.defaults.adapter = (async (config: InternalAxiosRequestConfig) => {
    seen.method = config.method
    seen.url = config.url
    seen.params = config.params
    seen.body = config.data ? JSON.parse(config.data as string) : undefined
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
})
