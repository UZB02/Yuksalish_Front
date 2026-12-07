import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import type { User } from '@/api/types'
import { useAuthStore } from './auth'
import { useFinanceSettingsStore } from './financeSettings'
import { useSchoolContextStore } from './school-context'

const get = vi.fn()
vi.mock('@/api/settings.api', () => ({
  settingsApi: { get: (...a: unknown[]) => get(...a) },
}))

const res = (enabled: boolean, twoPersonThreshold = 2_000_000) => ({
  effective: { enabled, twoPersonThreshold, cashDayClosing: true },
  global: {},
  override: null,
})
const flush = async () => {
  await nextTick()
  await new Promise((r) => setTimeout(r, 0))
}
function setup(user: Partial<User> | null) {
  setActivePinia(createPinia())
  const auth = useAuthStore()
  if (user) auth.setSession('t', { id: 'u1', permissions: [], ...user } as unknown as User)
  return { auth, school: useSchoolContextStore(), fin: useFinanceSettingsStore() }
}

beforeEach(() => {
  get.mockReset()
  localStorage.clear()
})

describe('financeSettings store', () => {
  it('standart o`chiq; kirmagan yoki moliya ruxsatsiz foydalanuvchi uchun so`rov yo`q', async () => {
    const a = setup(null)
    await flush()
    expect(a.fin.enabled).toBe(false)
    const b = setup({ role: 'school_admin', schoolId: 's1', permissions: ['students.view'] })
    await flush()
    expect(get).not.toHaveBeenCalled()
    expect(b.fin.enabled).toBe(false)
  })

  it('maktab xodimi (finance.*): o`z maktabi, enabled va chegara o`qiladi', async () => {
    get.mockResolvedValue(res(true, 2_000_000))
    const { fin } = setup({ role: 'school_admin', schoolId: 's1', permissions: ['finance.cash'] })
    await flush()
    expect(get).toHaveBeenCalledWith('finance', undefined)
    expect(fin.enabled).toBe(true)
    expect(fin.loaded).toBe(true)
    expect(fin.twoPersonThreshold).toBe(2_000_000)
  })

  it('xato bo`lsa modul o`chiq va yuklanmagan hisoblanadi', async () => {
    get.mockRejectedValue(new Error('403'))
    const { fin } = setup({ role: 'school_admin', schoolId: 's1', permissions: ['finance.view'] })
    await flush()
    expect(fin.enabled).toBe(false)
    expect(fin.loaded).toBe(false)
  })

  it('superadmin: maktab tanlanmaguncha so`rov yo`q; tanlangach shu maktab, almashsa qayta', async () => {
    get.mockImplementation((_k: string, sid?: string) => Promise.resolve(res(sid === 'A')))
    const { fin, school } = setup({ role: 'superadmin' })
    await flush()
    expect(get).not.toHaveBeenCalled()
    school.select('A')
    await flush()
    expect(get).toHaveBeenCalledWith('finance', 'A')
    expect(fin.enabled).toBe(true)
    school.select('B')
    await flush()
    expect(fin.enabled).toBe(false)
    expect(fin.loaded).toBe(true)
  })
})
