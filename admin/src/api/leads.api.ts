import { downloadFile } from './download'
import { deleteData, getData, getPage, http, sendData } from './http'
import type { ApiSuccess, Paginated } from './types'

/**
 * Lidlar (qabul CRM): /api/v1/leads/* va /api/v1/lead-tasks/*. Javob shakllari backend
 * `modules/leads/*.service.ts` dan olingan. Telefon ro'yxat/doskada maskalangan, lid tafsilotida to'liq.
 */
export const LEAD_STAGES = [
  'new',
  'contacted',
  'visit',
  'assessment',
  'offer',
  'won',
  'lost',
] as const
export type LeadStage = (typeof LEAD_STAGES)[number]
/** Doskada ustun bo'ladigan bosqichlar ("Rad etildi" pastda alohida qator) */
export const LEAD_BOARD_STAGES = [
  'new',
  'contacted',
  'visit',
  'assessment',
  'offer',
  'won',
] as const
export const LEAD_OPEN_STAGES = ['new', 'contacted', 'visit', 'assessment', 'offer'] as const

export const LEAD_SOURCES = [
  'call',
  'walk_in',
  'telegram',
  'instagram',
  'website',
  'referral',
  'open_day',
  'other',
] as const
export type LeadSource = (typeof LEAD_SOURCES)[number]

export const LEAD_RELATIONS = ['mother', 'father', 'other'] as const
export type LeadRelation = (typeof LEAD_RELATIONS)[number]

export const LEAD_TASK_TYPES = ['call', 'meeting', 'trial', 'test', 'documents', 'other'] as const
export type LeadTaskType = (typeof LEAD_TASK_TYPES)[number]
export type LeadTaskStatus = 'open' | 'done' | 'cancelled'

export const LEAD_CALL_OUTCOMES = ['answered', 'no_answer', 'call_back'] as const
export type LeadCallOutcome = (typeof LEAD_CALL_OUTCOMES)[number]

export interface LeadOwner {
  id: string
  fullName: string | null
}

export interface LeadListItem {
  id: string
  childFullName: string
  birthDate: string | null
  gender: 'male' | 'female' | null
  targetGrade: number | null
  targetAcademicYearId: string | null
  direction: string | null
  contactName: string
  phone: string
  phone2: string | null
  relation: LeadRelation
  currentSchool: string | null
  source: LeadSource
  sourceDetail: string | null
  createdVia: string
  /** Kutish ro'yxatida (kartada belgi uchun) */
  waitlisted?: boolean
  stage: LeadStage
  stageChangedAt: string
  lostReason: string | null
  ownerId: string | null
  owner: LeadOwner | null
  nextActionAt: string | null
  nextActionNote: string
  duplicateOf: string | null
  convertedAt: string | null
  piiPurgedAt: string | null
  createdAt: string
}

export interface BoardCard extends LeadListItem {
  tasks: { open: number; total: number }
  documents: { received: number; total: number }
}

export interface BoardStage {
  stage: LeadStage
  count: number
  hasMore: boolean
  cards: BoardCard[]
}

export interface Board {
  stages: BoardStage[]
  lostReasons: { reason: string; count: number }[]
  total: number
}

export type LeadDocStatus = 'pending' | 'received' | 'not_needed'
export const LEAD_DOC_STATUSES: readonly LeadDocStatus[] = ['pending', 'received', 'not_needed']

export interface LeadDocumentState {
  key: string
  status: LeadDocStatus
  by: string | null
  at: string | null
}

/** Kirish imtihoni natijasining nusxasi (backend `Lead.assessment`) */
export interface LeadAssessment {
  score: number
  maxScore: number
  passed: boolean | null
  at: string
}

export interface LeadInterview {
  scores: { key: string; value: number }[]
  total: number
  comment: string
  by: string | null
  at: string | null
}

export interface LeadWaitlist {
  grade: number
  academicYearId: string | null
  addedAt: string
  /** Navbat o'rni (1 dan); ochiq bo'lmagan lidda null */
  position: number | null
}

/** Lid tafsilotidagi `events[]` (L3): tadbirga yozilishlar */
export interface LeadEventItem {
  registrationId: string
  eventId: string
  title: string
  type: string
  startsAt: string
  place: string
  slotAt: string | null
  status: string
  eventStatus: string
}

export interface LeadDetail extends LeadListItem {
  lostNote: string
  examCandidateId: string | null
  assessment?: LeadAssessment | null
  studentId: string | null
  parentId: string | null
  parentLinkId?: string | null
  contractId: string | null
  documents?: LeadDocumentState[]
  interview?: LeadInterview | null
  waitlist?: LeadWaitlist | null
  events?: LeadEventItem[]
  consentAt: string | null
  createdBy: string | null
  updatedAt: string
  existingFamily: boolean
  openTasks: number
}

export interface LeadDuplicate {
  id: string
  childFullName: string
  phone: string
  stage: LeadStage
  ownerId: string | null
  ownerName: string | null
  createdAt: string
  similarName: boolean
  canOpen: boolean
}

export interface DuplicatesResult {
  items: LeadDuplicate[]
  existingFamily: boolean
  existingFamilyStudents: number
}

export interface LeadActivity {
  id: string
  type: 'call' | 'note' | 'meeting' | 'stage' | 'owner' | 'assessment' | 'system'
  outcome: LeadCallOutcome | null
  text: string
  fromStage: LeadStage | null
  toStage: LeadStage | null
  by: { id: string; fullName: string | null } | null
  at: string
}

export interface LeadTask {
  id: string
  leadId: string
  type: LeadTaskType
  dueAt: string
  assigneeId: string | null
  assignee: LeadOwner | null
  note: string
  status: LeadTaskStatus
  doneAt: string | null
  doneBy: string | null
  result: string
  isOverdue: boolean
  createdAt: string
}

export interface MyLeadTask extends LeadTask {
  lead: { id: string; childFullName: string; phone: string; stage: LeadStage }
}

export type TaskBucket = 'overdue' | 'today' | 'tomorrow' | 'week'

export interface MyTasksResult {
  items: MyLeadTask[]
  counts: Record<TaskBucket, number>
}

export interface LeadFilters {
  source?: LeadSource
  ownerId?: string
  targetGrade?: number
  targetAcademicYearId?: string
  q?: string
}

export interface LeadListParams extends LeadFilters {
  page?: number
  limit?: number
  stage?: LeadStage
  overdue?: boolean
  sort?: '-createdAt' | 'nextActionAt'
}

export interface LeadCreatePayload {
  childFullName: string
  birthDate?: string | null
  gender?: 'male' | 'female' | null
  targetGrade?: number | null
  targetAcademicYearId?: string | null
  direction?: string
  contactName?: string
  phone: string
  phone2?: string
  relation?: LeadRelation
  currentSchool?: string
  source?: LeadSource
  sourceDetail?: string
  ownerId?: string | null
  /** O'xshash ochiq lid bo'lsa ham yaratish ("Boshqa bola — davom etish") */
  force?: boolean
}

export type LeadUpdatePayload = Partial<Omit<LeadCreatePayload, 'force'>>

export interface StagePayload {
  stage: LeadStage
  expectedStage: LeadStage
  lostReason?: string
  lostNote?: string
  /** ISO sana-vaqt ("Keyingi yilga" eslatmasi) */
  remindAt?: string
}

export interface ActivityPayload {
  type: 'call' | 'note' | 'meeting'
  text?: string
  outcome?: LeadCallOutcome
}

export interface TaskCreatePayload {
  type: LeadTaskType
  /** ISO sana-vaqt (offset bilan) */
  dueAt: string
  assigneeId?: string | null
  note?: string
}

export interface CompletePayload {
  result: string
  outcome?: LeadCallOutcome
  next?: { type: LeadTaskType; dueAt: string; note?: string; assigneeId?: string | null }
}

// ---------- L2: qabul qilish ustasi ----------
export interface ConvertPreviewClass {
  id: string
  name: string
  grade: number
  academicYearId: string
  capacity: number | null
  count: number
  full: boolean
}

export interface ConvertPreviewDuplicate {
  id: string
  fullName: string
  birthDate: string | null
  classId: string
  className: string | null
  status: string
  linkedToOtherLead: boolean
}

export interface ConvertState {
  student: { id: string; fullName: string; classId: string; className: string | null } | null
  parent: { parentId: string | null; linkId: string | null } | null
  contract: { id: string | null } | null
  finished: boolean
  convertedAt: string | null
}

export interface ConvertPreview {
  lead: {
    id: string
    childFullName: string
    birthDate: string | null
    gender: 'male' | 'female' | null
    stage: LeadStage
    targetGrade: number | null
    targetAcademicYearId: string | null
    assessment: LeadAssessment | null
  }
  state: ConvertState
  duplicates: ConvertPreviewDuplicate[]
  classes: ConvertPreviewClass[]
  missingDocuments: { key: string; title: string }[]
  parent: { exists: boolean; id: string | null; fullName: string | null }
  financeEnabled: boolean
}

export interface ConvertStudentPayload {
  classId?: string
  fullName?: string
  birthDate?: string | null
  gender?: 'male' | 'female' | null
  linkExistingStudentId?: string
  allowOverCapacity?: boolean
}

export interface ConvertParentPayload {
  relation: LeadRelation
  isPayer: boolean
  fullName?: string
}

export interface ConvertContractPayload {
  feePlanId?: string | null
  monthlyAmount?: number
  startDate: string
  payerLinkId?: string | null
}

export interface ConvertResult {
  created: boolean
  state: ConvertState
  lead: LeadDetail
  contract?: { id: string; number: string; status: string; monthlyAmount: number }
}

export const leadsApi = {
  board: (filters: LeadFilters = {}) => getData<Board>('/leads/board', filters),
  duplicates: (phone: string, childName?: string) =>
    getData<DuplicatesResult>('/leads/duplicates', { phone, childName }),
  list: (params: LeadListParams = {}): Promise<Paginated<LeadListItem>> =>
    getPage('/leads', params),
  create: (payload: LeadCreatePayload) => sendData<LeadDetail>('post', '/leads', payload),
  get: (id: string) => getData<LeadDetail>(`/leads/${id}`),
  update: (id: string, payload: LeadUpdatePayload) =>
    sendData<LeadDetail>('patch', `/leads/${id}`, payload),
  remove: (id: string) => deleteData<{ id: string }>(`/leads/${id}`),
  changeStage: (id: string, payload: StagePayload) =>
    sendData<LeadDetail>('patch', `/leads/${id}/stage`, payload),

  activities: (id: string, params: { page?: number; limit?: number } = {}) =>
    getPage<LeadActivity>(`/leads/${id}/activities`, params),
  addActivity: (id: string, payload: ActivityPayload) =>
    sendData<LeadActivity>('post', `/leads/${id}/activities`, payload),

  tasks: (id: string, status?: LeadTaskStatus) =>
    getData<{ items: LeadTask[] }>(`/leads/${id}/tasks`, { status }),
  addTask: (id: string, payload: TaskCreatePayload) =>
    sendData<LeadTask>('post', `/leads/${id}/tasks`, payload),
  updateTask: (id: string, taskId: string, payload: Partial<TaskCreatePayload>) =>
    sendData<LeadTask>('patch', `/leads/${id}/tasks/${taskId}`, payload),
  cancelTask: (id: string, taskId: string) => deleteData<LeadTask>(`/leads/${id}/tasks/${taskId}`),

  myTasks: (bucket?: TaskBucket) => getData<MyTasksResult>('/lead-tasks/my', { bucket }),
  completeTask: (taskId: string, payload: CompletePayload) =>
    sendData<{ task: LeadTask; next: LeadTask | null }>(
      'post',
      `/lead-tasks/${taskId}/complete`,
      payload,
    ),

  // ---- L2 ----
  convertPreview: (id: string) => getData<ConvertPreview>(`/leads/${id}/convert/preview`),
  convertStudent: (id: string, payload: ConvertStudentPayload) =>
    sendData<ConvertResult>('post', `/leads/${id}/convert/student`, payload),
  convertParent: (id: string, payload: ConvertParentPayload) =>
    sendData<ConvertResult>('post', `/leads/${id}/convert/parent`, payload),
  convertContract: (id: string, payload: ConvertContractPayload) =>
    sendData<ConvertResult>('post', `/leads/${id}/convert/contract`, payload),
  convertFinish: (id: string) => sendData<ConvertResult>('post', `/leads/${id}/convert/finish`),

  examCandidate: (id: string, candidateId?: string) =>
    sendData<{ created: boolean; lead: LeadDetail }>(
      'post',
      `/leads/${id}/exam-candidate`,
      candidateId ? { candidateId } : {},
    ),
  setDocument: (id: string, key: string, status: LeadDocStatus) =>
    sendData<LeadDetail>('patch', `/leads/${id}/documents/${encodeURIComponent(key)}`, { status }),
  setInterview: (id: string, payload: InterviewPayload) =>
    sendData<LeadDetail>('put', `/leads/${id}/interview`, payload),
  setWaitlist: (id: string, payload: { grade: number; academicYearId: string }) =>
    sendData<LeadDetail>('put', `/leads/${id}/waitlist`, payload),
  clearWaitlist: (id: string) => deleteData<LeadDetail>(`/leads/${id}/waitlist`),

  // ---- L4: xabar shablonlari ----
  messagePreview: (id: string, template: string) =>
    getData<LeadMessagePreview>(`/leads/${id}/message-preview`, { template }),
  messageSent: (id: string, payload: { template: string; channel: 'copy' | 'telegram' }) =>
    sendData<LeadActivity>('post', `/leads/${id}/message-sent`, payload),

  // ---- L7: ma'lumotni tozalash va Excel import ----
  /** Saqlangan sozlamalar bo'yicha keyingi tozalashda nechta lid. `schoolId` - superadmin boshqa maktab uchun */
  async purgePreview(schoolId?: string): Promise<LeadPurgePreview> {
    const res = await http.get<ApiSuccess<LeadPurgePreview>>('/leads/purge-preview', {
      headers: schoolId ? { 'X-School-Id': schoolId } : undefined,
    })
    return res.data.data
  },
  purge: (id: string, confirmName: string) =>
    sendData<LeadDetail>('post', `/leads/${id}/purge`, { confirmName }),
  importTemplate: () =>
    downloadFile('/leads/import/template', { fallbackName: 'lidlar-shablon.xlsx' }),
  async importPreview(
    file: File,
    onProgress?: (percent: number) => void,
  ): Promise<LeadImportPreview> {
    const form = new FormData()
    form.append('file', file)
    const res = await http.post<ApiSuccess<LeadImportPreview>>('/leads/import/preview', form, {
      timeout: 120000,
      onUploadProgress: (e) => {
        if (onProgress && e.total) onProgress(Math.round((e.loaded / e.total) * 100))
      },
    })
    return res.data.data
  },
  importCommit: (sessionId: string, skipDuplicates: boolean) =>
    sendData<LeadImportResult>('post', `/leads/import/${sessionId}/commit`, { skipDuplicates }),
  importErrors: (sessionId: string) =>
    downloadFile(`/leads/import/${sessionId}/errors.xlsx`, {
      fallbackName: 'lidlar-import-xatolar.xlsx',
    }),
}

export interface LeadPurgePreview {
  enabled: boolean
  stale: number
  lost: number
  won: number
  total: number
  retentionDays: number
  wonRetentionDays: number
  staleDays: number
}

export type LeadImportStatus = 'new' | 'duplicate' | 'fileDuplicate' | 'error'
export interface LeadImportRow {
  row: number
  status: LeadImportStatus
  errors: string[]
  duplicateOfId: string | null
  mapped: {
    childFullName?: string
    phone?: string | null
    contactName?: string
    relation?: string
    birthDate?: string | null
    targetGrade?: number | null
    source?: string
    stage?: string
    lostReason?: string | null
    createdOn?: string | null
    note?: string
  }
}
export interface LeadImportCounts {
  total: number
  new: number
  duplicate: number
  fileDuplicate: number
  error: number
}
export interface LeadImportPreview {
  sessionId: string
  fileName: string
  expiresAt: string
  counts: LeadImportCounts
  rows: LeadImportRow[]
}
export interface LeadImportResult {
  created: number
  skipped: number
  counts: LeadImportCounts
  errors: number
}

/** `GET /leads/:id/message-preview`: to'ldirilgan matn; `missing` - qiymati topilmagan o'zgaruvchilar */
export interface LeadMessagePreview {
  template: { key: string; title: string }
  text: string
  missing: string[]
  telegramUrl: string | null
  variables: Record<string, string>
}

export interface InterviewPayload {
  scores: { key: string; value: number }[]
  comment: string
}
