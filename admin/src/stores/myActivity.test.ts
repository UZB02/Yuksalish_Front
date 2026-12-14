import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useMyActivityStore } from './myActivity'

const myWarnings = vi.fn()
const markSeen = vi.fn()
vi.mock('@/api/teacherActivity.api', () => ({
  teacherActivityApi: {
    myWarnings: (...a: unknown[]) => myWarnings(...a),
    markSeen: (...a: unknown[]) => markSeen(...a),
  },
}))

const w = (id: string, seenAt: string | null) => ({ id, seenAt })

beforeEach(() => {
  setActivePinia(createPinia())
  myWarnings.mockReset()
  markSeen.mockReset()
})

describe('myActivity store', () => {
  it('seenAt yo`qlar "yangi" hisoblanadi', async () => {
    myWarnings.mockResolvedValue({ warnings: [w('a', null), w('b', '2026-12-01T00:00:00Z')] })
    const s = useMyActivityStore()
    await s.load()
    expect(s.unseen.map((x) => x.id)).toEqual(['a'])
  })

  it('markAllSeen: faqat yangilarga seen yuboradi va holatni yangilaydi', async () => {
    myWarnings.mockResolvedValue({ warnings: [w('a', null), w('b', '2026-12-01T00:00:00Z')] })
    markSeen.mockResolvedValue({ id: 'a', seenAt: '2026-12-10T00:00:00Z' })
    const s = useMyActivityStore()
    await s.load()
    await s.markAllSeen()
    expect(markSeen).toHaveBeenCalledTimes(1)
    expect(markSeen).toHaveBeenCalledWith('a')
    expect(s.unseen).toHaveLength(0)
  })

  it('jim yuklash: xato bannerni buzmaydi', async () => {
    myWarnings.mockImplementation(() => Promise.reject(new Error('offline')))
    const s = useMyActivityStore()
    await expect(s.refreshQuiet()).resolves.toBeUndefined()
    expect(s.unseen).toHaveLength(0)
  })

  it('seen xatosi qolganlarini to`xtatmaydi', async () => {
    myWarnings.mockResolvedValue({ warnings: [w('a', null), w('b', null)] })
    markSeen.mockImplementation((id: string) =>
      id === 'a'
        ? Promise.reject(new Error('x'))
        : Promise.resolve({ id, seenAt: '2026-12-10T00:00:00Z' }),
    )
    const s = useMyActivityStore()
    await s.load()
    await s.markAllSeen()
    expect(s.unseen.map((x) => x.id)).toEqual(['a'])
  })
})
