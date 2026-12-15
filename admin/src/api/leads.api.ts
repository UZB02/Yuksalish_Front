import { deleteData, getData, getPage, sendData } from './http'
import type { Paginated } from './types'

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

export interface LeadDetail extends LeadListItem {
  lostNote: string
  examCandidateId: string | null
  studentId: string | null
  parentId: string | null
  contractId: string | null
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
}
