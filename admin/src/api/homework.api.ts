import { downloadFile } from './download'
import { deleteData, getData, http, sendData } from './http'
import type { ApiSuccess, Homework, HomeworkList, HomeworkReport } from './types'

export interface HomeworkQuery {
  /** Haftaning istalgan kuni (topshirish sanasi bo'yicha) */
  week?: string
  classId?: string
  subjectId?: string
}

export interface HomeworkCreatePayload {
  classId: string
  subjectId: string
  lessonDate: string
  dueDate: string
  text: string
}

/** Uy vazifasi (/homework): o'qituvchi `homework.create`, admin `homework.view` / `homework.delete` */
export const homeworkApi = {
  list: (q: HomeworkQuery) => getData<HomeworkList>('/homework', q),
  create: (payload: HomeworkCreatePayload) => sendData<Homework>('post', '/homework', payload),
  update: (id: string, payload: { text?: string; dueDate?: string }) =>
    sendData<Homework>('patch', `/homework/${id}`, payload),
  remove: (id: string) => deleteData<{ deleted: boolean }>(`/homework/${id}`),
  copy: (id: string, classIds: string[]) =>
    sendData<{ items: Homework[] }>('post', `/homework/${id}/copy`, { classIds }),
  /** Bittadan yuklanadi (multipart, maydon `file`) */
  addAttachment: async (id: string, file: File): Promise<Homework> => {
    const form = new FormData()
    form.append('file', file)
    const res = await http.post<ApiSuccess<Homework>>(`/homework/${id}/attachments`, form, {
      timeout: 60000,
    })
    return res.data.data
  },
  removeAttachment: (id: string, attId: string) =>
    deleteData<Homework>(`/homework/${id}/attachments/${attId}`),
  download: (id: string, attId: string, name: string) =>
    downloadFile(`/homework/${id}/attachments/${attId}`, { fallbackName: name }),
  report: (from: string, to: string) => getData<HomeworkReport>('/homework/report', { from, to }),
}
