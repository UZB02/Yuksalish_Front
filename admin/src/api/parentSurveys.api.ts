import { downloadFile } from './download'
import { getData, getPage, http, sendData } from './http'
import type {
  Paginated,
  Survey,
  SurveyPayload,
  SurveyResults,
  SurveyStatus,
  SurveyUpdatePayload,
} from './types'

/** Ota-onalar so'rovnomalari (/parent-surveys): `parents.surveys` */
export const parentSurveysApi = {
  list: (
    params: { status?: SurveyStatus; page?: number; limit?: number } = {},
  ): Promise<Paginated<Survey>> => getPage('/parent-surveys', params),
  get: (id: string) => getData<Survey>(`/parent-surveys/${id}`),
  create: (payload: SurveyPayload) => sendData<Survey>('post', '/parent-surveys', payload),
  update: (id: string, payload: SurveyUpdatePayload) =>
    sendData<Survey>('patch', `/parent-surveys/${id}`, payload),
  async remove(id: string): Promise<void> {
    await http.delete(`/parent-surveys/${id}`)
  },
  publish: (id: string) =>
    sendData<Survey & { recipients: number; notified: number }>(
      'post',
      `/parent-surveys/${id}/publish`,
    ),
  close: (id: string) => sendData<Survey>('post', `/parent-surveys/${id}/close`),
  remind: (id: string) => sendData<{ sent: number }>('post', `/parent-surveys/${id}/remind`),
  results: (id: string) => getData<SurveyResults>(`/parent-surveys/${id}/results`),
  excel: (id: string) =>
    downloadFile(`/parent-surveys/${id}/results.xlsx`, {
      fallbackName: 'sorovnoma-natijalari.xlsx',
    }),
}
