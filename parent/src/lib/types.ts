export interface Child {
  linkId: string
  fullName: string
  className: string
  schoolName: string
  relation: string
  hasPhoto: boolean
}
export type Section =
  | 'grades'
  | 'attendance'
  | 'conduct'
  | 'rating'
  | 'timetable'
  | 'exams'
  | 'homeroom'
  | 'finance'
  | 'reportCard'
  | 'events'
  | 'surveys'
  | 'homework'
export type AttCategory = 'present' | 'late' | 'absent_excused' | 'absent_unexcused'
export type DayStatus = AttCategory | 'partial'
export interface AttCounts {
  present: number
  late: number
  absent_excused: number
  absent_unexcused: number
  total: number
}
export interface Lesson {
  date: string
  weekday: number
  lessonNo: number
  subject: string
  teacherName: string | null
  change: string | null
  cancelled: boolean
  originalSubject: string | null
}
export interface ConductRecord {
  date: string
  typeName: string
  kind: string | null
  color: string | null
  value: number
  comment?: string
  teacherName?: string
}
export interface Summary {
  child: Child
  date: string
  grades?: {
    current: { period: { label: string }; average: number | null; count: number } | null
    today: {
      subjectId: string
      subject: string
      value: number
      lessonNo: number | null
      comment?: string
    }[]
  }
  attendance?: {
    today: {
      date: string
      recorded?: boolean
      status: DayStatus | null
      lessons: number
      attended: number
      late: number
      absent: number
    } | null
    month: { month: string; rate: number | null; counts: AttCounts } | null
    /** Joriy hafta Du–Sh (eski serverda yo'q bo'lishi mumkin) */
    week?: { from: string; to: string; days: { date: string; status: DayStatus }[] } | null
  }
  conduct?: { today: ConductRecord[] }
  rating?: {
    rated: boolean
    schoolRank: number | null
    classRank: number | null
    classTotal: number | null
    change: number | null
  } | null
  tomorrow?: { date: string; changes: Lesson[] }
  /** kalit yo'q = moliya o'chiq; null = yoqilgan, lekin ko'rsatadigan ma'lumot yo'q */
  finance?: FinanceBrief | null
  /** true = chorak tabeli yoqilgan */
  reportCard?: boolean
  /** faqat maktabda tadbirlar bo'limi yoqiq bo'lsa keladi */
  events?: boolean
  /** kalit faqat so'rovnomalar yoqilganda keladi */
  surveys?: boolean
  surveysPending?: number
  /** kalit yo'q = uy vazifasi o'chiq; null = ko'rsatadigan ma'lumot yo'q */
  homework?: { date: string; count: number; subjects: string[] } | null
}
/** GET /parent/children/:linkId/report-card. null blok ko'rsatilmaydi */
export interface ReportCard {
  school: { name: string }
  student: { fullName: string; className: string }
  year: { name: string }
  period: { key: string; name: string; from: string; to: string; current: boolean }
  periods: { key: string; name: string }[]
  homeroom: { fullName: string } | null
  subjects: { name: string; count: number; average: number | null; final: number | null }[]
  attendance: {
    days: number
    absentExcused: number
    absentUnexcused: number
    partialDays: number
    late: number
  } | null
  conduct: { positive: number; negative: number } | null
  rating: { rank: number; total: number } | null
  generatedAt: string
}
export interface FinanceNext {
  period: string
  amount: number
  dueDate: string
}
/** Summalar butun so'm; balance > 0 = qarz, < 0 = avans */
export interface FinanceBrief {
  balance: number
  overdue: number
  next: FinanceNext | null
}
export type DiscountKind = 'sibling' | 'staff_child' | 'achievement' | 'social' | 'other'
export type MonthStatus = 'paid' | 'partial' | 'debt' | 'current' | 'future' | 'none'
export type PayMethod = 'cash' | 'card_terminal' | 'bank' | 'click' | 'payme' | 'transfer'
export interface FinanceMonth {
  period: string
  gross: number | null
  discount: number | null
  due: number
  paid: number
  status: MonthStatus
  dueDate: string
}
export interface FinanceData {
  balance: number
  asOf: string
  contract: { number: string; status: string; startPeriod: string; endPeriod: string } | null
  monthly: { gross: number; net: number } | null
  discounts: { percent: number; kind: DiscountKind; fromPeriod: string; toPeriod: string }[]
  months: FinanceMonth[]
  opening: { due: number; paid: number } | null
  advance: number
  overdue: number
  next: FinanceNext | null
}
export interface FinancePayment {
  id: string
  kind: 'payment' | 'refund'
  amount: number
  date: string
  method: PayMethod | null
  receiptNo: string | null
  reversed: boolean
  hasReceipt: boolean
}
export interface GradesOverview {
  period: { type: string; key: string; label: string }
  options: { key: string; label: string }[]
  average: number | null
  count: number
  subjects: {
    subjectId: string
    name: string
    average: number | null
    count: number
    lastDate: string | null
    /** So'nggi baholar (eskidan yangiga), ko'pi bilan 4 ta */
    recent?: number[]
  }[]
  distribution?: Record<'2' | '3' | '4' | '5', number>
  previous?: { type: string; key: string; label: string; average: number | null } | null
}
export interface GradeDetail {
  subject: { id: string; name: string }
  average: number | null
  count: number
  distribution: Record<'2' | '3' | '4' | '5', number>
  teacherNames: string[]
  grades: { date: string; value: number; lessonNo: number | null; comment?: string }[]
  truncated: boolean
}
export interface AttMonth {
  month: string
  days: { date: string; status: DayStatus; category: AttCategory; lessons: number }[]
  counts: AttCounts
  rate: number | null
}
export interface AttDayLesson {
  lessonNo: number
  subject: string | null
  statusName: string
  shortName: string
  color: string
  category: AttCategory
  minutesLate: number | null
}
export interface AttDay {
  date: string
  status: DayStatus | null
  lessons: AttDayLesson[]
}
export interface Exam {
  attemptId: string
  title: string
  type: string
  date: string
  resultStatus: 'available' | 'unpublished' | 'pending'
  earned?: number
  max?: number
  percent?: number
  passed?: boolean | null
  essayPending?: boolean
  questions?: number
  correct?: number
  wrong?: number
  spentSeconds?: number | null
  /** Faqat tafsilotda; maydon yo'q = sozlama o'chiq yoki natija yo'q */
  topics?: ExamTopic[]
}
/** `percent` null = savol kam, foiz hisoblanmaydi */
export interface ExamTopic {
  name: string
  correct: number
  total: number
  percent: number | null
}
/** GET /parent/children/:linkId/exam-topics[?subjectId=]; 404 = sozlama o'chiq */
export interface ExamTopicsSummary {
  subjects: { id: string; name: string }[]
  topics: (ExamTopic & { weak: boolean; exams: number })[]
}
export interface Rating {
  period: { label: string }
  rated: boolean
  score: number | null
  schoolRank: number | null
  classRank: number | null
  schoolTotal: number | null
  classTotal: number | null
  change: number | null
  history: {
    label: string
    rank: number | null
    score: number | null
    total: number | null
    announcedAt?: string
  }[]
}
export interface Homeroom {
  fullName: string
  subjects: string[]
  hasPhoto: boolean
  contactPhone?: string
}

/** Xabar turlari (ota-ona kabineti Telegram bildirishnomalari) */
export const NOTIFY_KINDS = [
  'attendance',
  'grades',
  'digest',
  'weekly',
  'exams',
  'finance',
  'announcements',
  'events',
  'surveys',
  'homework',
] as const
export type NotifyKind = (typeof NOTIFY_KINDS)[number]
export type NotifyFlags = Record<NotifyKind, boolean>

/** GET|PATCH /parent/notify-prefs. `available.<tur>` false bo'lsa maktab sozlamasi shu turni o'chirgan */
export interface NotifyPrefs extends NotifyFlags {
  telegramLinked: boolean
  available?: Partial<NotifyFlags>
  children: ({
    linkId: string
    fullName: string
    className: string
    schoolName: string
    available?: Partial<NotifyFlags>
  } & NotifyFlags)[]
}

/** Ota-onalar so'rovnomasi (GET /parent/surveys[/:id]); `questions` faqat tafsilotda */
export interface SurveyQuestion {
  id: string
  type: 'single' | 'multi' | 'scale5' | 'text'
  text: string
  options: string[]
  required: boolean
}
export interface Survey {
  id: string
  title: string
  description: string
  anonymous: boolean
  perChild: boolean
  schoolName: string | null
  closesAt: string | null
  publishedAt: string | null
  state: 'active' | 'ended'
  answered: boolean
  children: { linkId: string; fullName: string; className: string; answered: boolean }[]
  questionCount: number
  questions?: SurveyQuestion[]
}

/** Ota-onaga e'lon (GET /parent/announcements[/:id]). Ro'yxatda `excerpt`, tafsilotda `body` */
/** E'lon rasmi: url/thumbUrl imzoli, 10 daqiqa amal qiladi (token kerak emas) */
export interface AnnouncementImage {
  id: string
  w: number
  h: number
  url: string
  thumbUrl: string
}

export interface Announcement {
  id: string
  title: string
  body?: string
  excerpt?: string
  importance: 'normal' | 'important'
  schoolName: string | null
  audience: {
    type: 'school' | 'classes' | 'students'
    classNames: string[]
    children: string[]
  }
  /** homeroom = sinf rahbari, administration = maktab ma'muriyati */
  author: 'homeroom' | 'administration'
  createdAt: string
  expiresAt: string | null
  expired: boolean
  read: boolean
  readAt: string | null
  acknowledged: boolean
  ackAt: string | null
  /** Ro'yxatda: rasmlar soni va birinchi rasm eskizi */
  imageCount?: number
  thumbUrl?: string | null
  /** Tafsilotda */
  images?: AnnouncementImage[]
}
export type AnnouncementFilter = 'all' | 'unread' | 'important'
export interface PageMeta {
  page: number
  limit: number
  total: number
  totalPages: number
}

export type EventKind = 'meeting' | 'event'
export type RsvpAnswer = 'yes' | 'no'
export interface EventChild {
  linkId: string
  fullName: string
  className: string
  answer: RsvpAnswer | null
}
/** Majlis yoki tadbir (GET /parent/events[/:id]) */
export interface ParentEvent {
  id: string
  kind: EventKind
  title: string
  description: string
  startsAt: string
  endsAt: string
  place: string
  status: 'active' | 'cancelled'
  past: boolean
  rsvp: boolean
  rsvpUntil: string | null
  canAnswer: boolean
  schoolName: string | null
  children: EventChild[]
}

/** GET /parent/children/:linkId/homework. `url` imzolangan (10 daqiqa) */
export interface HomeworkAttachment {
  id: string
  kind: 'image' | 'pdf'
  name: string
  size: number
  url: string
  thumbUrl?: string
}
export interface HomeworkItem {
  id: string
  subject: { id: string; name: string }
  /** faqat shu fanda bir nechta o'qituvchi bo'lsa */
  teacherName?: string
  lessonDate: string
  dueDate: string
  text: string
  edited: boolean
  attachments: HomeworkAttachment[]
}
export interface HomeworkList {
  from: string
  to: string
  items: HomeworkItem[]
}
