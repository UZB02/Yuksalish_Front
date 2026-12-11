import { getData, getPage, http, sendData } from './http'
import type {
  Announcement,
  AnnouncementPayload,
  AnnouncementImageUpload,
  AnnouncementPreview,
  AnnouncementRecipient,
  AnnouncementRecipientFilter,
  AnnouncementStatus,
  ApiSuccess,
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
  /** Bitta rasm yuklash (multipart, maydon `file`); e'lon yaratishda `imageIds` bilan bog'lanadi */
  async uploadImage(
    file: File,
    onProgress?: (percent: number) => void,
  ): Promise<AnnouncementImageUpload> {
    const form = new FormData()
    form.append('file', file)
    const res = await http.post<ApiSuccess<AnnouncementImageUpload>>(
      '/parent-announcements/images',
      form,
      {
        timeout: 120000,
        onUploadProgress: (e) => {
          if (onProgress && e.total) onProgress(Math.round((e.loaded / e.total) * 100))
        },
      },
    )
    return res.data.data
  },
  /** Rasm Authorization talab qiladi (<img src> bo'lmaydi): blob sifatida olinadi */
  async imageBlob(id: string, thumb = false): Promise<Blob> {
    const res = await http.get<Blob>(`/parent-announcements/images/${id}${thumb ? '/thumb' : ''}`, {
      responseType: 'blob',
    })
    return res.data
  },
  /** Faqat o'z pending rasmini o'chiradi */
  async deleteImage(id: string): Promise<void> {
    await http.delete(`/parent-announcements/images/${id}`)
  },
}
