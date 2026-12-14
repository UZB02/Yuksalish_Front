import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios'
import { useAuthStore } from '@/stores/auth'
import { http } from './http'
import { teacherActivityApi } from './teacherActivity.api'

interface Seen {
  method?: string
  url?: string
  params?: Record<string, unknown>
  body?: unknown
  type?: unknown
}

function mockAdapter(data: unknown = { success: true, data: {} }, headers: object = {}): Seen {
  const seen: Seen = {}
  http.defaults.adapter = (async (config: InternalAxiosRequestConfig) => {
    seen.method = config.method
    seen.url = config.url
    seen.params = config.params
    seen.type = config.responseType
    seen.body = config.data ? JSON.parse(config.data as string) : undefined
    return { status: 200, statusText: 'OK', headers, config, data }
  }) as AxiosAdapter
  return seen
}

describe('teacherActivityApi', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useAuthStore().setSession('tok', {
      id: '1',
      fullName: 'A',
      username: 'a',
      role: 'school_admin',
      schoolId: 's1',
      permissions: ['teachers.activity'],
      isActive: true,
      lastLoginAt: null,
      createdAt: '',
    })
  })

  it("network va teachers: yo'l va bo'sh parametrlar tashlanadi", async () => {
    let seen = mockAdapter({ success: true, data: { schools: [] } })
    await teacherActivityApi.network({ from: '2026-12-01', to: '2026-12-07' })
    expect(seen.url).toBe('/teacher-activity/network')
    expect(seen.params).toEqual({ from: '2026-12-01', to: '2026-12-07' })

    seen = mockAdapter({ success: true, data: { teachers: [] } })
    await teacherActivityApi.teachers({ from: '2026-12-01', to: '2026-12-07', classId: '' })
    expect(seen.url).toBe('/teacher-activity/teachers')
    expect(seen.params).toEqual({ from: '2026-12-01', to: '2026-12-07' })
  })

  it("includeInactive=false va weeks so'rovi serverga ketadi", async () => {
    let seen = mockAdapter({ success: true, data: { teachers: [] } })
    await teacherActivityApi.teachers({
      from: '2026-12-01',
      to: '2026-12-07',
      includeInactive: false,
    })
    expect(seen.params).toEqual({ from: '2026-12-01', to: '2026-12-07', includeInactive: false })

    seen = mockAdapter({ success: true, data: { weeks: [], teachers: [], threshold: 70 } })
    await teacherActivityApi.weeks({
      weeks: 12,
      subjectId: 's1',
      includeInactive: true,
      classId: '',
    })
    expect(seen.url).toBe('/teacher-activity/weeks')
    expect(seen.params).toEqual({ weeks: 12, subjectId: 's1', includeInactive: true })
  })

  it("o'qituvchi tafsiloti va /me", async () => {
    let seen = mockAdapter()
    await teacherActivityApi.teacher('t1', { from: '2026-12-01', to: '2026-12-07' })
    expect(seen.url).toBe('/teacher-activity/teachers/t1')
    seen = mockAdapter()
    await teacherActivityApi.me({ from: '2026-12-01' })
    expect(seen.url).toBe('/teacher-activity/me')
    seen = mockAdapter({ success: true, data: { warnings: [] } })
    const r = await teacherActivityApi.myWarnings()
    expect(seen.url).toBe('/teacher-activity/me/warnings')
    expect(r.warnings).toEqual([])
  })

  it('Excel: blob so`raydi, nomni sarlavhadan oladi', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:x')
    URL.revokeObjectURL = vi.fn()
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const seen = mockAdapter(new Blob(['x']), {
      'content-disposition': "attachment; filename*=UTF-8''oqituvchilar.xlsx",
    })
    const name = await teacherActivityApi.exportXlsx({ from: '2026-12-01', to: '2026-12-07' })
    expect(name).toBe('oqituvchilar.xlsx')
    expect(seen.url).toBe('/teacher-activity/teachers/export.xlsx')
    expect(seen.type).toBe('blob')
    expect(click).toHaveBeenCalledTimes(1)
  })

  it('ogohlantirish: yuborish, rad etish (sabab), qayta baholash, seen', async () => {
    let seen = mockAdapter()
    await teacherActivityApi.sendWarning('w1')
    expect([seen.method, seen.url]).toEqual(['post', '/teacher-activity/warnings/w1/send'])

    seen = mockAdapter()
    await teacherActivityApi.dismissWarning('w1', 'Kasal bo`lgan')
    expect(seen.url).toBe('/teacher-activity/warnings/w1/dismiss')
    expect(seen.body).toEqual({ reason: 'Kasal bo`lgan' })

    seen = mockAdapter()
    await teacherActivityApi.evaluate('2026-12-07')
    expect(seen.url).toBe('/teacher-activity/warnings/evaluate')
    expect(seen.body).toEqual({ weekKey: '2026-12-07' })

    seen = mockAdapter()
    await teacherActivityApi.evaluate()
    expect(seen.body).toEqual({})

    seen = mockAdapter()
    await teacherActivityApi.markSeen('w2')
    expect(seen.url).toBe('/teacher-activity/me/warnings/w2/seen')

    seen = mockAdapter()
    await teacherActivityApi.warnings({ status: 'candidate', weekKey: '2026-12-07' })
    expect(seen.params).toEqual({ status: 'candidate', weekKey: '2026-12-07' })
  })

  it("kalendar va ta'til CRUD", async () => {
    let seen = mockAdapter()
    await teacherActivityApi.createCalendar({
      scope: 'global',
      from: '2026-12-31',
      to: '2027-01-02',
      kind: 'holiday',
      title: 'Yangi yil',
    })
    expect([seen.method, seen.url]).toEqual(['post', '/teacher-activity/calendar'])
    seen = mockAdapter()
    await teacherActivityApi.updateCalendar('c1', { title: 'X' })
    expect([seen.method, seen.url]).toEqual(['patch', '/teacher-activity/calendar/c1'])
    seen = mockAdapter()
    await teacherActivityApi.removeCalendar('c1')
    expect([seen.method, seen.url]).toEqual(['delete', '/teacher-activity/calendar/c1'])

    seen = mockAdapter()
    await teacherActivityApi.createLeave({ teacherId: 't1', from: '2026-12-01', to: '2026-12-03' })
    expect([seen.method, seen.url]).toEqual(['post', '/teacher-activity/leaves'])
    seen = mockAdapter()
    await teacherActivityApi.updateLeave('l1', { reason: null })
    expect(seen.body).toEqual({ reason: null })
    seen = mockAdapter()
    await teacherActivityApi.removeLeave('l1')
    expect([seen.method, seen.url]).toEqual(['delete', '/teacher-activity/leaves/l1'])
    seen = mockAdapter({ success: true, data: [] })
    await teacherActivityApi.leaves({ teacherId: 't1' })
    expect(seen.params).toEqual({ teacherId: 't1' })
  })
})
