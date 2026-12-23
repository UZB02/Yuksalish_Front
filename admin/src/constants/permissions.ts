import type { PermissionMeta } from '@/api/types'

export const PERMISSIONS = {
  DASHBOARD_VIEW: 'dashboard.view',
  CLASSES_MANAGE: 'classes.manage',
  STUDENTS_VIEW: 'students.view',
  STUDENTS_MANAGE: 'students.manage',
  TEACHERS_MANAGE: 'teachers.manage',
  TEACHERS_ACTIVITY: 'teachers.activity',
  SCORES_CREATE: 'scores.create',
  SCORES_EDIT: 'scores.edit',
  GRADES_CREATE: 'grades.create',
  GRADES_EDIT: 'grades.edit',
  SUBJECTS_MANAGE: 'subjects.manage',
  REPORTS_VIEW: 'reports.view',
  REPORTS_EXPORT: 'reports.export',
  AUDIT_VIEW: 'audit.view',
  ATTENDANCE_TAKE: 'attendance.take',
  ATTENDANCE_EDIT: 'attendance.edit',
  ATTENDANCE_VIEW: 'attendance.view',
  ATTENDANCE_SETTINGS: 'attendance.settings',
  TIMETABLE_VIEW: 'timetable.view',
  TIMETABLE_MANAGE: 'timetable.manage',
  TIMETABLE_SUBSTITUTE: 'timetable.substitute',
  EXAMS_QUESTIONS: 'exams.questions',
  EXAMS_MANAGE: 'exams.manage',
  EXAMS_GRADE: 'exams.grade',
  EXAMS_RESULTS: 'exams.results',
  PARENTS_MANAGE: 'parents.manage',
  PARENTS_ANNOUNCE: 'parents.announce',
  PARENTS_ANNOUNCE_CLASS: 'parents.announce.class',
  PARENTS_SURVEYS: 'parents.surveys',
  FINANCE_VIEW: 'finance.view',
  FINANCE_CASH: 'finance.cash',
  FINANCE_MANAGE: 'finance.manage',
  FINANCE_APPROVE: 'finance.approve',
  FINANCE_REPORTS: 'finance.reports',
  LEADS_VIEW: 'leads.view',
  LEADS_MANAGE: 'leads.manage',
  LEADS_CONVERT: 'leads.convert',
  LEADS_REPORTS: 'leads.reports',
} as const

/** Moliya ruxsatlari. Berish: faqat superadmin (school_admin rolida; PermissionEditor allowed) */
export const FINANCE_PERMISSIONS: readonly string[] = [
  PERMISSIONS.FINANCE_VIEW,
  PERMISSIONS.FINANCE_CASH,
  PERMISSIONS.FINANCE_MANAGE,
  PERMISSIONS.FINANCE_APPROVE,
  PERMISSIONS.FINANCE_REPORTS,
]

/** O'qituvchida doim mavjud ruxsatlar (TZ 4.5.3): ro'yxatda bo'lmasa ham ruxsat beriladi. */
export const TEACHER_ALWAYS: readonly string[] = ['attendance.take', 'exams.questions']

/**
 * Zaxira: /meta/permissions javob bermasa ishlatiladi.
 * `label` va `group` - i18n kalitlari (permissions.items.*, permissions.groups.*).
 */
export const FALLBACK_PERMISSIONS: PermissionMeta[] = [
  {
    key: 'dashboard.view',
    group: 'dashboard',
    label: 'dashboard.view',
    roles: ['school_admin', 'teacher'],
  },
  { key: 'classes.manage', group: 'classes', label: 'classes.manage', roles: ['school_admin'] },
  {
    key: 'students.view',
    group: 'students',
    label: 'students.view',
    roles: ['school_admin', 'teacher'],
  },
  { key: 'students.manage', group: 'students', label: 'students.manage', roles: ['school_admin'] },
  { key: 'teachers.manage', group: 'teachers', label: 'teachers.manage', roles: ['school_admin'] },
  {
    key: 'teachers.activity',
    group: 'teachers',
    label: 'teachers.activity',
    roles: ['school_admin'],
  },
  {
    key: 'scores.create',
    group: 'scores',
    label: 'scores.create',
    roles: ['school_admin', 'teacher'],
  },
  { key: 'scores.edit', group: 'scores', label: 'scores.edit', roles: ['school_admin', 'teacher'] },
  {
    key: 'grades.create',
    group: 'grades',
    label: 'grades.create',
    roles: ['school_admin', 'teacher'],
  },
  { key: 'grades.edit', group: 'grades', label: 'grades.edit', roles: ['school_admin', 'teacher'] },
  { key: 'subjects.manage', group: 'subjects', label: 'subjects.manage', roles: ['school_admin'] },
  {
    key: 'reports.view',
    group: 'reports',
    label: 'reports.view',
    roles: ['school_admin', 'teacher'],
  },
  {
    key: 'reports.export',
    group: 'reports',
    label: 'reports.export',
    roles: ['school_admin', 'teacher'],
  },
  { key: 'audit.view', group: 'audit', label: 'audit.view', roles: ['school_admin'] },
  {
    key: 'attendance.take',
    group: 'attendance',
    label: 'attendance.take',
    roles: ['school_admin', 'teacher'],
  },
  {
    key: 'attendance.edit',
    group: 'attendance',
    label: 'attendance.edit',
    roles: ['school_admin', 'teacher'],
  },
  {
    key: 'attendance.view',
    group: 'attendance',
    label: 'attendance.view',
    roles: ['school_admin', 'teacher'],
  },
  {
    key: 'attendance.settings',
    group: 'attendance',
    label: 'attendance.settings',
    roles: ['school_admin'],
  },
  {
    key: 'timetable.view',
    group: 'timetable',
    label: 'timetable.view',
    roles: ['school_admin', 'teacher'],
  },
  {
    key: 'timetable.manage',
    group: 'timetable',
    label: 'timetable.manage',
    roles: ['school_admin'],
  },
  {
    key: 'timetable.substitute',
    group: 'timetable',
    label: 'timetable.substitute',
    roles: ['school_admin'],
  },
  {
    key: 'exams.questions',
    group: 'exams',
    label: 'exams.questions',
    roles: ['school_admin', 'teacher'],
  },
  { key: 'exams.manage', group: 'exams', label: 'exams.manage', roles: ['school_admin'] },
  {
    key: 'exams.grade',
    group: 'exams',
    label: 'exams.grade',
    roles: ['school_admin', 'teacher'],
  },
  {
    key: 'exams.results',
    group: 'exams',
    label: 'exams.results',
    roles: ['school_admin', 'teacher'],
  },
  { key: 'parents.manage', group: 'parents', label: 'parents.manage', roles: ['school_admin'] },
  {
    key: 'parents.announce',
    group: 'parents',
    label: 'parents.announce',
    roles: ['school_admin'],
  },
  {
    key: 'parents.announce.class',
    group: 'parents',
    label: 'parents.announce.class',
    roles: ['teacher'],
  },
  { key: 'parents.surveys', group: 'parents', label: 'parents.surveys', roles: ['school_admin'] },
  ...FINANCE_PERMISSIONS.map((key) => ({
    key,
    group: 'finance',
    label: key,
    roles: ['school_admin' as const],
  })),
  ...(['leads.view', 'leads.manage', 'leads.convert', 'leads.reports'] as const).map((key) => ({
    key,
    group: 'leads',
    label: key,
    roles: ['school_admin' as const],
  })),
]
