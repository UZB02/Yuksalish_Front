import { getData, getPage, sendData } from './http'
import type {
  Announcement,
  AnnouncementPayload,
  AnnouncementPreview,
  AnnouncementRecipient,
  AnnouncementRecipientFilter,
  AnnouncementStatus,
  Paginated,
} from './types'

/** Ota-onalarga e'lonlar (/parent-announcements): `parents.announce` yoki `parents.announce.class` */
export const parentAnnouncementsApi = {
  list: (
    params: { status?: AnnouncementStatus; page?: number; limit?: number } = {},
  ): Promise<Paginated<Announcement>> => getPage('/parent-announcements', params),
  get: (id: string) => getData<Announcement>(`/parent-announcements/${id}`),
  /** preview=true: hech narsa saqlanmaydi, faqat oluvchilar soni */
  preview: (payload: AnnouncementPayload) =>
    sendData<AnnouncementPreview>('post', '/parent-announcements', { ...payload, preview: true }),
  create: (payload: AnnouncementPayload) =>
    sendData<Announcement>('post', '/parent-announcements', { ...payload, preview: false }),
  recipients: (
    id: string,
    params: { filter?: AnnouncementRecipientFilter; page?: number; limit?: number } = {},
  ): Promise<Paginated<AnnouncementRecipient>> =>
    getPage(`/parent-announcements/${id}/recipients`, params),
  withdraw: (id: string) => sendData<Announcement>('post', `/parent-announcements/${id}/withdraw`),
}
