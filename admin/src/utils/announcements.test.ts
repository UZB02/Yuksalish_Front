import { describe, expect, it } from 'vitest'
import type { Announcement, AnnouncementStats } from '@/api/types'
import { announcementKpis, expiresAtFromDate, hasSending, pct } from './announcements'

const ann = (
  over: Partial<Omit<Announcement, 'stats'>> & { stats?: Partial<AnnouncementStats> } = {},
) => {
  const { stats, ...rest } = over
  return {
    id: 'a',
    status: 'sent',
    createdAt: '2026-12-05T10:00:00.000Z',
    ...rest,
    stats: {
      recipients: 100,
      tgQueued: 0,
      tgSent: 80,
      tgFailed: 0,
      noTelegram: 20,
      read: 50,
      acknowledged: 10,
      ...stats,
    },
  } as Announcement
}

describe('announcements utils', () => {
  it("muddat: sana -> kun oxiri, Toshkent ofseti; bo'sh = null", () => {
    expect(expiresAtFromDate('2026-12-12')).toBe('2026-12-12T23:59:59+05:00')
    expect(expiresAtFromDate('')).toBeNull()
  })

  it('pct: maxraj 0 bo`lsa null', () => {
    expect(pct(1, 3)).toBe(33)
    expect(pct(0, 0)).toBeNull()
  })

  it("KPI: faqat shu oy, qaytarib olinganlar kirmaydi, oluvchi bo'yicha vaznlangan", () => {
    const now = new Date('2026-12-10T12:00:00')
    const k = announcementKpis(
      [
        ann({ id: '1' }),
        ann({ id: '2', stats: { recipients: 300, read: 250, noTelegram: 30 } }),
        ann({ id: '3', status: 'withdrawn' }),
        ann({ id: '4', createdAt: '2026-11-01T10:00:00.000Z' }),
      ],
      now,
    )
    expect(k.sentMonth).toBe(2)
    expect(k.avgRead).toBe(75) // (50+250)/(100+300)
    expect(k.noTelegram).toBe(13) // 50/400
  })

  it("KPI: e'lon yo'q bo'lsa foizlar null", () => {
    expect(announcementKpis([])).toEqual({ sentMonth: 0, avgRead: null, noTelegram: null })
  })

  it('hasSending', () => {
    expect(hasSending([ann({ status: 'sent' }), ann({ status: 'sending' })])).toBe(true)
    expect(hasSending([ann({ status: 'sent' })])).toBe(false)
  })
})
