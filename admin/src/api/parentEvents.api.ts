import { downloadFile } from './download'
import { getData, sendData } from './http'
import type { ParentEvent, ParentEventDetail, ParentEventPayload } from './types'

/** Majlislar va tadbirlar (/parent-events): `parents.announce` yoki `parents.announce.class` */
export const parentEventsApi = {
  list: (month: string) => getData<ParentEvent[]>('/parent-events', { month }),
  get: (id: string) => getData<ParentEventDetail>(`/parent-events/${id}`),
  create: (payload: ParentEventPayload) => sendData<ParentEvent>('post', '/parent-events', payload),
  update: (id: string, payload: Partial<ParentEventPayload>) =>
    sendData<ParentEvent>('patch', `/parent-events/${id}`, payload),
  cancel: (id: string) => sendData<ParentEvent>('post', `/parent-events/${id}/cancel`),
  exportExcel: (id: string) =>
    downloadFile(`/parent-events/${id}/export`, { fallbackName: 'tadbir.xlsx' }),
}
