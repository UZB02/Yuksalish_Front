import { getData, sendData } from './http'
import type { LeadCreatePayload, LeadDetail, LeadRelation, LeadStage } from './leads.api'

/**
 * Qabul tadbirlari (L3): /api/v1/admission-events/*. Javob shakllari backend
 * `modules/leads/leads.events.*.service.ts` dan olingan. Vaqtlar ISO (UTC), ko'rsatish Asia/Tashkent.
 */
export const EVENT_TYPES = ['open_day', 'test_day', 'trial_lesson', 'interview_day'] as const
export type EventType = (typeof EVENT_TYPES)[number]
export type EventStatus = 'planned' | 'done' | 'cancelled'
export type RegStatus = 'registered' | 'attended' | 'no_show' | 'cancelled'
export const REG_STATUSES: readonly RegStatus[] = ['registered', 'attended', 'no_show', 'cancelled']

export interface EventSlot {
  at: string
  capacity: number
  registeredCount: number
}

export interface AdmissionEvent {
  id: string
  type: EventType
  title: string
  startsAt: string
  endsAt: string | null
  place: string
  note: string
  capacity: number | null
  slots: EventSlot[]
  targetGrades: number[]
  examSessionId: string | null
  status: EventStatus
  registeredCount: number
  attendedCount: number
  noShowCount: number
  createdAt: string
}

export interface EventRegistration {
  id: string
  eventId: string
  leadId: string
  slotAt: string | null
  status: RegStatus
  attendedAt: string | null
  taskId: string | null
  createdAt: string
  lead: {
    id: string
    childFullName: string
    contactName: string
    relation: LeadRelation | null
    /** Maskalangan */
    phone: string
    targetGrade: number | null
    stage: LeadStage
    hasExamCandidate: boolean
  } | null
}

export interface EventListParams {
  status?: EventStatus
  type?: EventType
  /** YYYY-MM-DD (Asia/Tashkent kuni) */
  from?: string
  to?: string
}

export interface EventSlotInput {
  at: string
  capacity: number
}

export interface EventCreatePayload {
  type: EventType
  title: string
  startsAt: string
  endsAt?: string | null
  place: string
  note: string
  capacity?: number | null
  slots: EventSlotInput[]
  targetGrades: number[]
}

export type EventPatchPayload = Partial<Omit<EventCreatePayload, 'type'>>

export type WalkInPayload = Omit<LeadCreatePayload, 'source'> & { slotAt?: string | null }

export interface RegisterResult {
  registered: EventRegistration[]
  skipped: { leadId: string; reason: string }[]
  event: AdmissionEvent
}

export interface PushToExamResult {
  examSessionId: string
  added: number
  skipped: number
  total: number | null
  candidatesCreated: number
  skippedLeads: { leadId: string; childFullName: string; reason: string }[]
  errors: { leadId: string; childFullName: string; message: string }[]
}

export const admissionEventsApi = {
  list: (params: EventListParams = {}) =>
    getData<{ items: AdmissionEvent[] }>('/admission-events', params),
  get: (id: string) => getData<AdmissionEvent>(`/admission-events/${id}`),
  create: (payload: EventCreatePayload) =>
    sendData<AdmissionEvent>('post', '/admission-events', payload),
  update: (id: string, payload: EventPatchPayload) =>
    sendData<AdmissionEvent>('patch', `/admission-events/${id}`, payload),
  cancel: (id: string) =>
    sendData<{ event: AdmissionEvent; cancelledRegistrations: number }>(
      'post',
      `/admission-events/${id}/cancel`,
    ),
  done: (id: string) =>
    sendData<{ event: AdmissionEvent; noShowMarked: number }>(
      'post',
      `/admission-events/${id}/done`,
    ),

  registrations: (id: string, status?: RegStatus) =>
    getData<{ items: EventRegistration[] }>(`/admission-events/${id}/registrations`, { status }),
  register: (id: string, payload: { leadIds: string[]; slotAt?: string | null }) =>
    sendData<RegisterResult>('post', `/admission-events/${id}/registrations`, payload),
  walkIn: (id: string, payload: WalkInPayload) =>
    sendData<{ lead: LeadDetail; registration: EventRegistration; event: AdmissionEvent }>(
      'post',
      `/admission-events/${id}/walk-in`,
      payload,
    ),
  setStatus: (id: string, regId: string, status: 'attended' | 'no_show' | 'cancelled') =>
    sendData<EventRegistration>('patch', `/admission-events/${id}/registrations/${regId}`, {
      status,
    }),
  moveSlot: (id: string, regId: string, slotAt: string) =>
    sendData<EventRegistration>('patch', `/admission-events/${id}/registrations/${regId}`, {
      slotAt,
    }),

  setExamSession: (id: string, examSessionId: string | null) =>
    sendData<AdmissionEvent>('post', `/admission-events/${id}/exam-session`, { examSessionId }),
  pushToExam: (id: string, attendedOnly: boolean) =>
    sendData<PushToExamResult>('post', `/admission-events/${id}/push-to-exam`, { attendedOnly }),
}
