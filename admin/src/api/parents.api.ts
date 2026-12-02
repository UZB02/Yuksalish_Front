import { downloadFile } from './download'
import { deleteData, getData, getPage, http, sendData } from './http'
import type {
  ApiSuccess,
  ClassInvites,
  ClassInvitesPayload,
  FromPhonePreview,
  FromPhoneResult,
  Paginated,
  ParentImportPreview,
  ParentImportResult,
  ParentAddPayload,
  ParentLinkItem,
  ParentLinkRow,
  ParentLinksParams,
  ParentsCoverage,
  ParentsCoverageStudent,
  ParentsCoverageStudentsParams,
  ParentLinkUpdatePayload,
  ParentRelation,
  StudentInvite,
  StudentParents,
} from './types'

/** Admin: ota-onalar hisobi va bog'lash (/parents, `parents.manage`) */
export const parentsApi = {
  /** Maktab linklari: eng yangi birinchi */
  list: (params: ParentLinksParams = {}): Promise<Paginated<ParentLinkRow>> =>
    getPage('/parents', params),
  forStudent: (studentId: string) => getData<StudentParents>(`/parents/students/${studentId}`),
  add: (studentId: string, payload: ParentAddPayload) =>
    sendData<ParentLinkItem>('post', `/parents/students/${studentId}`, payload),
  /** Kod javobda faqat bir marta qaytadi */
  invite: (studentId: string, relation?: ParentRelation) =>
    sendData<StudentInvite>('post', `/parents/students/${studentId}/invite`, { relation }),
  inviteClass: (classId: string, payload: ClassInvitesPayload) =>
    sendData<ClassInvites>('post', `/parents/classes/${classId}/invites`, payload),
  updateLink: (linkId: string, payload: ParentLinkUpdatePayload) =>
    sendData<ParentLinkItem>('patch', `/parents/links/${linkId}`, payload),
  removeLink: (linkId: string) => deleteData<{ deleted: boolean }>(`/parents/links/${linkId}`),
  fromPhonePreview: (classId?: string) =>
    sendData<FromPhonePreview>('post', '/parents/from-phone/preview', { classId }),
  fromPhoneConfirm: (expected: number, classId?: string) =>
    sendData<FromPhoneResult>('post', '/parents/from-phone/confirm', { classId, expected }),
  importTemplate: () =>
    downloadFile('/parents/import/template', { fallbackName: 'ota-onalar-shablon.xlsx' }),
  async importPreview(
    file: File,
    onProgress?: (percent: number) => void,
  ): Promise<ParentImportPreview> {
    const form = new FormData()
    form.append('file', file)
    const res = await http.post<ApiSuccess<ParentImportPreview>>('/parents/import/preview', form, {
      timeout: 120000,
      onUploadProgress: (e) => {
        if (onProgress && e.total) onProgress(Math.round((e.loaded / e.total) * 100))
      },
    })
    return res.data.data
  },
  importConfirm: (importId: string) =>
    sendData<ParentImportResult>('post', '/parents/import/confirm', { importId }),
  importErrors: (importId: string) =>
    downloadFile(`/parents/import/${importId}/errors`, { fallbackName: 'xato-qatorlar.xlsx' }),
  /** Qamrov: umumiy ko'rsatkichlar va sinflar kesimi */
  stats: () => getData<ParentsCoverage>('/parents/stats'),
  /** Qamrov: filtr bo'yicha o'quvchilar (sahifalangan) */
  statsStudents: (
    params: ParentsCoverageStudentsParams = {},
  ): Promise<Paginated<ParentsCoverageStudent>> => getPage('/parents/stats/students', params),
  /** Qamrov hisoboti (Excel): autentifikatsiyali yuklash */
  exportCoverage: (): Promise<string> =>
    downloadFile('/reports/parents-coverage/export', {
      params: { format: 'xlsx' },
      fallbackName: 'ota-onalar-qamrovi.xlsx',
    }),
  /** Faqat superadmin: telefonni almashtirish (ikki marta kiritiladi, joriy parol bilan) */
  changePhone: (
    parentId: string,
    payload: { phone: string; phoneConfirm: string; currentPassword: string },
  ) =>
    sendData<{ id: string; phone: string; phoneVerifiedAt: null }>(
      'patch',
      `/parents/${parentId}/phone`,
      payload,
    ),
}
