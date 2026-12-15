import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios'
import { http } from './http'

const downloadFile = vi.hoisted(() => vi.fn())
vi.mock('./download', () => ({ downloadFile }))
import { leadReportsApi } from './leadReports.api'

interface Seen {
  method?: string
  url?: string
  params?: Record<string, unknown>
  body?: unknown
}
function mock(data: unknown = { success: true, data: {} }): Seen {
  const seen: Seen = {}
  http.defaults.adapter = (async (config: InternalAxiosRequestConfig) => {
    seen.method = config.method
    seen.url = config.url
    seen.params = config.params
    seen.body = config.data ? JSON.parse(config.data as string) : undefined
    return { status: 200, statusText: 'OK', headers: {}, config, data }
  }) as AxiosAdapter
  return seen
}

describe('leadReportsApi', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    downloadFile.mockReset()
  })

  it('summary: bo`sh filtrlar tozalanadi', async () => {
    const s = mock()
    await leadReportsApi.summary({
      from: '2026-09-01',
      to: '2026-12-01',
      ownerId: '',
      source: 'call',
    })
    expect(s.url).toBe('/lead-reports/summary')
    expect(s.params).toEqual({ from: '2026-09-01', to: '2026-12-01', source: 'call' })
  })

  it('kpi va network yo`llari', async () => {
    let s = mock()
    await leadReportsApi.kpi()
    expect(s.url).toBe('/lead-reports/kpi')
    s = mock()
    await leadReportsApi.network({ from: '2026-01-01', to: '2026-03-01' })
    expect(s.url).toBe('/lead-reports/network')
    expect(s.params).toEqual({ from: '2026-01-01', to: '2026-03-01' })
  })

  it('exportXlsx: blob yuklash, parametrlar tozalanadi', async () => {
    downloadFile.mockResolvedValue('f.xlsx')
    const name = await leadReportsApi.exportXlsx({ from: '2026-01-01', academicYearId: '' })
    expect(name).toBe('f.xlsx')
    expect(downloadFile).toHaveBeenCalledWith('/lead-reports/export.xlsx', {
      params: { from: '2026-01-01' },
      fallbackName: 'qabul-hisoboti.xlsx',
    })
  })

  it('reja: GET yil bilan, PUT tanasi', async () => {
    let s = mock()
    await leadReportsApi.targets('y1')
    expect(s.url).toBe('/admission-targets')
    expect(s.params).toEqual({ academicYearId: 'y1' })
    s = mock()
    await leadReportsApi.saveTargets({
      academicYearId: 'y1',
      items: [{ grade: 1, targetCount: 60 }],
    })
    expect(s.method).toBe('put')
    expect(s.body).toEqual({ academicYearId: 'y1', items: [{ grade: 1, targetCount: 60 }] })
  })

  it('xarajat: ro`yxat, upsert (PUT), o`chirish', async () => {
    let s = mock()
    await leadReportsApi.costs({ from: '2026-01-01' })
    expect(s.url).toBe('/lead-source-costs')
    s = mock()
    await leadReportsApi.saveCost({
      source: 'instagram',
      period: '2026-12',
      amount: 9_000_000,
      note: '',
    })
    expect(s.method).toBe('put')
    expect(s.body).toMatchObject({ source: 'instagram', period: '2026-12', amount: 9_000_000 })
    s = mock()
    await leadReportsApi.removeCost('c1')
    expect(s.method).toBe('delete')
    expect(s.url).toBe('/lead-source-costs/c1')
  })
})
