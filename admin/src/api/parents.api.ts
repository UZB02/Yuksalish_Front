import { downloadFile } from './download'
import { deleteData, getData, getPage, sendData } from './http'
import type {
  ClassInvites,
  ClassInvitesPayload,
  FromPhonePreview,
  FromPhoneResult,
  Paginated,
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
