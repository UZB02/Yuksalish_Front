import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getData, getPage, sendData } from './http'
import { parentAnnouncementsApi } from './parentAnnouncements.api'

vi.mock('./http', () => ({
  getData: vi.fn(async () => ({})),
  getPage: vi.fn(async () => ({ items: [], meta: {} })),
  sendData: vi.fn(async () => ({})),
}))

beforeEach(() => vi.clearAllMocks())

const payload = {
  title: 'T',
  body: 'B',
  importance: 'normal' as const,
  expiresAt: null,
  audience: { type: 'school' as const },
}

describe('parentAnnouncementsApi', () => {
  it("ro'yxat va tafsilot", async () => {
    await parentAnnouncementsApi.list({ status: 'sending', page: 2, limit: 20 })
    expect(getPage).toHaveBeenCalledWith('/parent-announcements', {
      status: 'sending',
      page: 2,
      limit: 20,
    })
    await parentAnnouncementsApi.get('a1')
    expect(getData).toHaveBeenCalledWith('/parent-announcements/a1')
  })

  it('preview=true saqlamaydi, create preview=false yuboradi', async () => {
    await parentAnnouncementsApi.preview(payload)
    expect(sendData).toHaveBeenLastCalledWith('post', '/parent-announcements', {
      ...payload,
      preview: true,
    })
    await parentAnnouncementsApi.create(payload)
    expect(sendData).toHaveBeenLastCalledWith('post', '/parent-announcements', {
      ...payload,
      preview: false,
    })
  })

  it('oluvchilar va qaytarib olish', async () => {
    await parentAnnouncementsApi.recipients('a1', { filter: 'unread', page: 1, limit: 20 })
    expect(getPage).toHaveBeenCalledWith('/parent-announcements/a1/recipients', {
      filter: 'unread',
      page: 1,
      limit: 20,
    })
    await parentAnnouncementsApi.withdraw('a1')
    expect(sendData).toHaveBeenLastCalledWith('post', '/parent-announcements/a1/withdraw')
  })
})
