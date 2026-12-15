import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/api/errors'
import { useTaskComplete } from './useTaskComplete'

const completeTask = vi.fn()
vi.mock('@/api/leads.api', async (orig) => ({
  ...(await orig<typeof import('@/api/leads.api')>()),
  leadsApi: { completeTask: (...a: unknown[]) => completeTask(...a) },
}))

const fixedNow = () => new Date(2026, 11, 14, 9, 0)

describe('useTaskComplete: vazifa bajarish oqimi', () => {
  beforeEach(() => {
    completeTask.mockReset()
  })

  it('begin: keyingi vazifa standart yoqilgan, ertaga 10:00', () => {
    const t = useTaskComplete(fixedNow)
    t.begin({ id: 't1', type: 'call' })
    expect(t.form.nextEnabled).toBe(true)
    expect(t.form.nextDueAt).toBe('2026-12-15T10:00')
  })

  it('natija majburiy; qo`ng`iroqda natija tugmasi ham majburiy', async () => {
    const t = useTaskComplete(fixedNow)
    t.begin({ id: 't1', type: 'call' })
    expect((await t.submit()).status).toBe('invalid')
    expect(t.errors.value).toMatchObject({ result: 'required', outcome: 'required' })
    expect(completeTask).not.toHaveBeenCalled()
  })

  it('qo`ng`iroq bo`lmagan vazifada outcome yuborilmaydi', async () => {
    const t = useTaskComplete(fixedNow)
    t.begin({ id: 't2', type: 'meeting' })
    t.form.result = 'Keldi'
    t.form.nextEnabled = false
    completeTask.mockResolvedValue({ task: {}, next: null })
    expect((await t.submit()).status).toBe('done')
    expect(completeTask).toHaveBeenCalledWith('t2', {
      result: 'Keldi',
      outcome: undefined,
      next: undefined,
    })
    expect(t.task.value).toBeNull()
  })

  it('natija + keyingi vazifa bilan yuboriladi', async () => {
    const t = useTaskComplete(fixedNow)
    t.begin({ id: 't1', type: 'call' })
    t.form.result = '  Sinov darsiga yozildi '
    t.form.outcome = 'answered'
    t.form.nextType = 'trial'
    completeTask.mockResolvedValue({ task: {}, next: { id: 'n1' } })
    const r = await t.submit()
    expect(r).toMatchObject({ status: 'done' })
    const body = completeTask.mock.calls[0]![1]
    expect(body.result).toBe('Sinov darsiga yozildi')
    expect(body.outcome).toBe('answered')
    expect(body.next).toEqual({
      type: 'trial',
      dueAt: new Date('2026-12-15T10:00').toISOString(),
      note: undefined,
    })
  })

  it('409: vazifa allaqachon bajarilgan', async () => {
    const t = useTaskComplete(fixedNow)
    t.begin({ id: 't1', type: 'other' })
    t.form.result = 'x'
    completeTask.mockImplementation(async () => {
      throw new ApiError('CONFLICT', 'x', 409)
    })
    const r = await t.submit().catch((e) => ({ status: 'THROWN ' + String(e) }))
    expect(r.status).toBe('already')
  })
})
