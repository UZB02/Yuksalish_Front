import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { ApiError } from '@/api/errors'
import { useLeadProfile } from './useLeadProfile'
import { useMyLeadTasks } from './useMyLeadTasks'

const api = {
  get: vi.fn(),
  tasks: vi.fn(),
  activities: vi.fn(),
  changeStage: vi.fn(),
  myTasks: vi.fn(),
}
vi.mock('@/api/leads.api', async (orig) => ({
  ...(await orig<typeof import('@/api/leads.api')>()),
  leadsApi: new Proxy(
    {},
    {
      get:
        (_t, k: string) =>
        (...a: unknown[]) =>
          (api as unknown as Record<string, (...x: unknown[]) => unknown>)[k]!(...a),
    },
  ),
}))

const lead = (stage: string) => ({ id: 'l1', stage, phone: '+998901234567' })

describe('useLeadProfile', () => {
  beforeEach(() => {
    Object.values(api).forEach((f) => f.mockReset())
    api.get.mockResolvedValue(lead('new'))
    api.tasks.mockResolvedValue({ items: [] })
    api.activities.mockResolvedValue({ items: [], meta: { total: 0 } })
  })

  it('bosqichni expectedStage bilan o`zgartiradi; won ga o`tkazmaydi', async () => {
    const p = useLeadProfile(ref('l1'))
    await p.load()
    api.changeStage.mockResolvedValue(lead('visit'))
    expect(await p.setStage('visit')).toBe('saved')
    expect(api.changeStage).toHaveBeenCalledWith('l1', { stage: 'visit', expectedStage: 'new' })
    expect(await p.setStage('won')).toBe('won-blocked')
    expect(await p.setStage('visit')).toBe('same')
  })

  it('409: lid qayta yuklanadi', async () => {
    const p = useLeadProfile(ref('l1'))
    await p.load()
    api.changeStage.mockImplementation(async () => {
      throw new ApiError('CONFLICT', 'x', 409, [], { currentStage: 'offer' })
    })
    api.get.mockResolvedValue(lead('offer'))
    expect(await p.setStage('contacted')).toBe('conflict')
    expect(p.lead.value?.stage).toBe('offer')
  })

  it('404: notFound', async () => {
    api.get.mockImplementation(async () => {
      throw new ApiError('NOT_FOUND', 'x', 404)
    })
    const p = useLeadProfile(ref('zz'))
    await p.load()
    expect(p.error.value).toBe('notFound')
  })
})

describe('useMyLeadTasks', () => {
  it('guruhlar takrorlanmaydi (hafta = bugun/ertadan tashqari)', async () => {
    const t = (id: string) => ({ id })
    const counts = { overdue: 1, today: 1, tomorrow: 0, week: 2 }
    api.myTasks.mockImplementation(async (b: string) => ({
      counts,
      items: { overdue: [t('a')], today: [t('b')], tomorrow: [], week: [t('b'), t('c')] }[b],
    }))
    const m = useMyLeadTasks()
    await m.load()
    expect(m.groups.value.week.map((x) => x.id)).toEqual(['c'])
    expect(m.counts.value.overdue).toBe(1)
  })
})
