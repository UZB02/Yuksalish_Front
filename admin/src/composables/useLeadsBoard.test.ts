import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/api/errors'
import type { BoardCard, LeadStage } from '@/api/leads.api'
import { useLeadsBoard } from './useLeadsBoard'

const board = vi.fn()
const changeStage = vi.fn()
vi.mock('@/api/leads.api', async (orig) => ({
  ...(await orig<typeof import('@/api/leads.api')>()),
  leadsApi: {
    board: (...a: unknown[]) => board(...a),
    changeStage: (...a: unknown[]) => changeStage(...a),
  },
}))

const card = (id: string, stage: LeadStage, nextActionAt: string | null = null) =>
  ({
    id,
    childFullName: id,
    stage,
    nextActionAt,
    tasks: { open: 0, total: 0 },
    documents: { received: 0, total: 5 },
    owner: null,
  }) as unknown as BoardCard

function serverBoard() {
  const stages = (
    ['new', 'contacted', 'visit', 'assessment', 'offer', 'won', 'lost'] as LeadStage[]
  ).map((s) => ({
    stage: s,
    count: s === 'new' ? 2 : s === 'contacted' ? 1 : 0,
    hasMore: false,
    cards:
      s === 'new'
        ? [card('a', 'new'), card('b', 'new')]
        : s === 'contacted'
          ? [card('c', 'contacted')]
          : [],
  }))
  return { stages, lostReasons: [], total: 3 }
}

async function loaded() {
  board.mockResolvedValue(serverBoard())
  const b = useLeadsBoard()
  await b.load()
  return b
}

describe('useLeadsBoard: sudrash mantiqi', () => {
  beforeEach(() => {
    board.mockReset()
    changeStage.mockReset()
  })

  it('doskani yuklaydi: ustunlar va ochiq lidlar soni', async () => {
    const b = await loaded()
    expect(b.columns.value.new.cards.map((c) => c.id)).toEqual(['a', 'b'])
    expect(b.openCount.value).toBe(3)
  })

  it('optimistik: server javobidan oldin karta yangi ustunda; expectedStage yuboriladi', async () => {
    const b = await loaded()
    let resolve!: () => void
    changeStage.mockReturnValue(new Promise<void>((r) => (resolve = r)))
    const p = b.drop('a', 'new', 'visit')
    expect(b.columns.value.visit.cards.map((c) => c.id)).toEqual(['a'])
    expect(b.columns.value.new.count).toBe(1)
    expect(b.columns.value.visit.count).toBe(1)
    resolve()
    expect(await p).toBe('saved')
    expect(changeStage).toHaveBeenCalledWith('a', { stage: 'visit', expectedStage: 'new' })
  })

  it('xatoda karta joyiga (shu indeksga) qaytadi, sonlar tiklanadi', async () => {
    const b = await loaded()
    changeStage.mockRejectedValue(new ApiError('NETWORK', 'x', 0))
    expect(await b.drop('a', 'new', 'offer')).toBe('error')
    expect(b.columns.value.new.cards.map((c) => c.id)).toEqual(['a', 'b'])
    expect(b.columns.value.offer.cards).toEqual([])
    expect(b.columns.value.new.count).toBe(2)
    expect(b.columns.value.offer.count).toBe(0)
  })

  it('409: joyiga qaytadi va doska serverdan qayta yuklanadi', async () => {
    const b = await loaded()
    changeStage.mockRejectedValue(new ApiError('CONFLICT', 'x', 409, [], { currentStage: 'visit' }))
    expect(await b.drop('a', 'new', 'offer')).toBe('conflict')
    expect(board).toHaveBeenCalledTimes(2)
  })

  it('"Qabul qilindi" ga tashlash bloklangan: API chaqirilmaydi, karta joyida', async () => {
    const b = await loaded()
    expect(await b.drop('a', 'new', 'won')).toBe('won-blocked')
    expect(changeStage).not.toHaveBeenCalled()
    expect(b.columns.value.new.cards).toHaveLength(2)
  })

  it('"Qabul qilindi" ga tashlash (leads.convert bor): usta ochiladi, stage o`zgarmaydi', async () => {
    const b = await loaded()
    expect(await b.drop('a', 'new', 'won', { canConvert: true })).toBe('convert')
    expect(changeStage).not.toHaveBeenCalled()
    expect(b.columns.value.new.cards).toHaveLength(2)
    expect(b.columns.value.won.cards).toHaveLength(0)
    // qabul qilingan lid yana ham qulflangan
    expect(await b.drop('a', 'won', 'new', { canConvert: true })).toBe('locked')
  })

  it('qabul qilingan lidni ko`chirib bo`lmaydi', async () => {
    const b = await loaded()
    expect(await b.drop('a', 'won', 'new')).toBe('locked')
  })

  it('"Rad etildi": oyna ochiladi, bekor qilinsa hech narsa o`zgarmaydi', async () => {
    const b = await loaded()
    expect(await b.drop('a', 'new', 'lost')).toBe('lost-modal')
    expect(b.pendingLost.value).toEqual({ id: 'a', from: 'new' })
    expect(b.pendingLostCard()?.id).toBe('a')
    b.cancelLost()
    expect(b.pendingLost.value).toBeNull()
    expect(changeStage).not.toHaveBeenCalled()
    expect(b.columns.value.new.cards).toHaveLength(2)
  })

  it('"Rad etildi" tasdiqlanganda sabab va eslatma yuboriladi', async () => {
    const b = await loaded()
    changeStage.mockResolvedValue({})
    await b.drop('b', 'new', 'lost')
    const r = await b.confirmLost({
      lostReason: 'Keyingi yilga',
      remindAt: '2027-05-01T04:00:00.000Z',
    })
    expect(r).toBe('saved')
    expect(changeStage).toHaveBeenCalledWith('b', {
      stage: 'lost',
      expectedStage: 'new',
      lostReason: 'Keyingi yilga',
      remindAt: '2027-05-01T04:00:00.000Z',
    })
    expect(b.pendingLost.value).toBeNull()
  })

  it('"faqat muddati o`tgan" filtri mijozda', async () => {
    const b = await loaded()
    b.columns.value.new.cards = [
      card('x', 'new', '2020-01-01T00:00:00Z'),
      card('y', 'new', '2999-01-01T00:00:00Z'),
      card('z', 'new', null),
    ]
    b.overdueOnly.value = true
    expect(b.visibleCards('new').map((c) => c.id)).toEqual(['x'])
  })
})
