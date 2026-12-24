import type { Component } from 'vue'
import {
  BarChart3,
  BookOpenCheck,
  CalendarCheck,
  CalendarRange,
  ClipboardCheck,
  History,
  GraduationCap,
  Layers,
  ListChecks,
  NotebookPen,
  BookText,
  Palette,
  Shapes,
  Trophy,
  Settings as SettingsIcon,
  Users,
  UserCheck,
  Library,
  FileQuestion,
  ClipboardList,
  Settings2,
  LayoutDashboard,
  AlertCircle,
  School as SchoolIcon,
  ShieldCheck,
  FileBarChart,
  FileSpreadsheet,
  ScrollText,
  NotebookText,
  CalendarClock,
  CalendarDays,
  Crown,
  UserRoundCheck,
  HeartHandshake,
  Wallet,
  FileText,
  Tags,
  Network,
  Activity,
  UserPlus,
  Contact,
} from 'lucide-vue-next'
import type { Role } from '@/api/types'
import type { FeatureKey } from '@/stores/features'
import { FINANCE_PERMISSIONS, PERMISSIONS } from './permissions'

export type NavGroupKey =
  | 'myWork'
  | 'academic'
  | 'grading'
  | 'attendance'
  | 'exams'
  | 'finance'
  | 'admission'
  | 'results'
  | 'reference'
  | 'system'

export interface NavGroup {
  key: NavGroupKey
  labelKey: string
  icon: Component
}

/** Menyu guruhlari (ko'rsatish tartibida). Guruhsiz bandlar (dashboard) tepada turadi. */
export const NAV_GROUPS: NavGroup[] = [
  { key: 'myWork', labelKey: 'nav.groups.myWork', icon: UserCheck },
  { key: 'academic', labelKey: 'nav.groups.academic', icon: GraduationCap },
  { key: 'grading', labelKey: 'nav.groups.grading', icon: ClipboardCheck },
  { key: 'attendance', labelKey: 'nav.groups.attendance', icon: CalendarCheck },
  { key: 'exams', labelKey: 'nav.groups.exams', icon: ClipboardList },
  { key: 'finance', labelKey: 'nav.groups.finance', icon: Wallet },
  { key: 'admission', labelKey: 'nav.groups.admission', icon: UserPlus },
  { key: 'results', labelKey: 'nav.groups.results', icon: Trophy },
  { key: 'reference', labelKey: 'nav.groups.reference', icon: Library },
  { key: 'system', labelKey: 'nav.groups.system', icon: Settings2 },
]

export interface NavItem {
  /** Menyu guruhi (yo'q bo'lsa - tepada, guruhsiz) */
  group?: NavGroupKey
  /** Router nomi */
  name: string
  labelKey: string
  icon: Component
  roles?: Role[]
  permission?: string
  anyPermission?: string[]
  /** Shu yo'l prefikslaridagi sahifalar ham ushbu bandni faol qiladi (ichki sahifalar) */
  activePrefixes?: string[]
  /** Modul maktab uchun yoqilgan bo'lsa ko'rinadi (feature flag) */
  feature?: FeatureKey
  /** Faqat o'qituvchi uchun qo'shimcha shart (masalan, o'z testlarini yaratish yoqilgan) */
  teacherFeature?: FeatureKey
  /** Moliya moduli: maktabda finance.enabled bo'lishi shart (superadmin bundan mustasno, izoh bilan ko'rinadi) */
  financeModule?: boolean
  /** Lidlar moduli: maktabda leads.enabled bo'lishi shart (superadmin uchun ham: backend o'chiq maktabda 403 beradi) */
  leadsModule?: boolean
  /** Faqat superadmin maktab tanlamagan holatda ko'rinadi (barcha maktablar ko'rinishi) */
  leadsNetwork?: boolean
}

export const NAV_ITEMS: NavItem[] = [
  {
    name: 'dashboard',
    labelKey: 'nav.dashboard',
    icon: LayoutDashboard,
    permission: PERMISSIONS.DASHBOARD_VIEW,
  },
  {
    name: 'my-classes',
    group: 'myWork',
    labelKey: 'nav.myClasses',
    icon: BookOpenCheck,
    roles: ['teacher'],
  },
  {
    name: 'my-scores',
    group: 'myWork',
    labelKey: 'nav.myScores',
    icon: History,
    roles: ['teacher'],
    permission: PERMISSIONS.SCORES_CREATE,
  },
  {
    name: 'schools',
    group: 'system',
    labelKey: 'nav.schools',
    icon: SchoolIcon,
    roles: ['superadmin'],
  },
  {
    name: 'school-admins',
    group: 'system',
    labelKey: 'nav.schoolAdmins',
    icon: ShieldCheck,
    roles: ['superadmin'],
  },
  {
    name: 'academic-years',
    group: 'academic',
    labelKey: 'nav.academicYears',
    icon: CalendarRange,
    roles: ['superadmin', 'school_admin'],
    permission: PERMISSIONS.CLASSES_MANAGE,
  },
  {
    name: 'classes',
    group: 'academic',
    labelKey: 'nav.classes',
    icon: Layers,
    roles: ['superadmin', 'school_admin'],
    anyPermission: [PERMISSIONS.CLASSES_MANAGE, PERMISSIONS.STUDENTS_VIEW],
  },
  {
    name: 'scoring',
    group: 'grading',
    labelKey: 'nav.scoring',
    icon: ClipboardCheck,
    roles: ['superadmin', 'school_admin'],
    anyPermission: [PERMISSIONS.SCORES_CREATE, PERMISSIONS.SCORES_EDIT],
  },
  {
    name: 'grading',
    group: 'grading',
    labelKey: 'nav.grading',
    icon: NotebookPen,
    anyPermission: [PERMISSIONS.GRADES_CREATE, PERMISSIONS.GRADES_EDIT],
  },
  {
    name: 'scores-history',
    group: 'grading',
    labelKey: 'nav.scoresHistory',
    icon: History,
    roles: ['superadmin', 'school_admin'],
    anyPermission: [PERMISSIONS.REPORTS_VIEW, PERMISSIONS.SCORES_EDIT, PERMISSIONS.STUDENTS_VIEW],
  },
  {
    name: 'attendance',
    group: 'attendance',
    labelKey: 'nav.attendance',
    icon: CalendarCheck,
    anyPermission: [PERMISSIONS.ATTENDANCE_TAKE, PERMISSIONS.ATTENDANCE_VIEW],
  },
  {
    name: 'attendance-history',
    group: 'attendance',
    labelKey: 'nav.attendanceHistory',
    icon: BarChart3,
    anyPermission: [PERMISSIONS.ATTENDANCE_VIEW, PERMISSIONS.ATTENDANCE_TAKE],
  },
  {
    name: 'students',
    group: 'academic',
    labelKey: 'nav.students',
    icon: Users,
    anyPermission: [PERMISSIONS.STUDENTS_VIEW, PERMISSIONS.STUDENTS_MANAGE],
  },
  {
    name: 'ratings',
    group: 'results',
    labelKey: 'nav.ratings',
    icon: Trophy,
    anyPermission: [PERMISSIONS.REPORTS_VIEW],
  },
  {
    name: 'reports',
    group: 'results',
    labelKey: 'nav.reports',
    icon: FileBarChart,
    anyPermission: [PERMISSIONS.REPORTS_VIEW],
  },
  {
    name: 'teachers',
    group: 'academic',
    labelKey: 'nav.teachers',
    icon: GraduationCap,
    roles: ['superadmin', 'school_admin'],
    permission: PERMISSIONS.TEACHERS_MANAGE,
  },
  {
    name: 'behavior-types',
    group: 'reference',
    labelKey: 'nav.behaviorTypes',
    icon: Palette,
    roles: ['superadmin'],
  },
  {
    name: 'subjects',
    group: 'reference',
    labelKey: 'nav.subjects',
    icon: Shapes,
    roles: ['superadmin', 'school_admin'],
    permission: PERMISSIONS.SUBJECTS_MANAGE,
  },
  {
    name: 'attendance-statuses',
    group: 'reference',
    labelKey: 'nav.attendanceStatuses',
    icon: ListChecks,
    roles: ['superadmin'],
  },
  {
    name: 'audit-logs',
    group: 'system',
    labelKey: 'nav.audit',
    icon: ScrollText,
    roles: ['superadmin', 'school_admin'],
    anyPermission: [PERMISSIONS.AUDIT_VIEW],
  },
  {
    name: 'settings',
    group: 'system',
    labelKey: 'nav.settings',
    icon: SettingsIcon,
    roles: ['superadmin', 'school_admin'],
    // Sozlamalar tablari (visibleSettingsTabs) bilan bir xil: kamida bitta tab ko'rinsa kiradi
    anyPermission: [
      PERMISSIONS.ATTENDANCE_SETTINGS,
      PERMISSIONS.EXAMS_MANAGE,
      PERMISSIONS.LEADS_MANAGE,
    ],
  },
  {
    name: 'journal',
    group: 'grading',
    labelKey: 'nav.journal',
    icon: NotebookText,
    anyPermission: [PERMISSIONS.GRADES_CREATE, PERMISSIONS.GRADES_EDIT, PERMISSIONS.REPORTS_VIEW],
  },
  {
    name: 'homework',
    group: 'grading',
    labelKey: 'nav.homework',
    icon: BookText,
    anyPermission: [PERMISSIONS.HOMEWORK_CREATE, PERMISSIONS.HOMEWORK_VIEW],
    feature: 'homework',
  },
  {
    name: 'timetable',
    group: 'academic',
    labelKey: 'nav.timetable',
    icon: CalendarClock,
    anyPermission: [PERMISSIONS.TIMETABLE_VIEW, PERMISSIONS.TIMETABLE_MANAGE],
  },
  {
    name: 'my-timetable',
    group: 'myWork',
    labelKey: 'nav.myTimetable',
    icon: CalendarDays,
    roles: ['teacher'],
  },
  {
    name: 'substitutions',
    group: 'academic',
    labelKey: 'nav.substitutions',
    icon: UserRoundCheck,
    permission: PERMISSIONS.TIMETABLE_SUBSTITUTE,
  },
  {
    name: 'exam-tasks',
    group: 'exams',
    labelKey: 'nav.examTasks',
    icon: ClipboardCheck,
    roles: ['teacher'],
    anyPermission: [PERMISSIONS.EXAMS_QUESTIONS, PERMISSIONS.EXAMS_MANAGE],
    feature: 'exams',
    activePrefixes: ['/exams/tasks', '/exams/blocks'],
  },
  {
    name: 'exam-questions',
    group: 'exams',
    labelKey: 'nav.examQuestions',
    icon: FileQuestion,
    anyPermission: [PERMISSIONS.EXAMS_QUESTIONS, PERMISSIONS.EXAMS_MANAGE],
    feature: 'exams',
    activePrefixes: ['/exams/questions', '/exams/subjects', '/exams/topics'],
  },
  {
    name: 'exam-sessions',
    group: 'exams',
    labelKey: 'nav.examSessions',
    icon: CalendarClock,
    anyPermission: [PERMISSIONS.EXAMS_QUESTIONS, PERMISSIONS.EXAMS_MANAGE],
    feature: 'exams',
    teacherFeature: 'teacherQuizzes',
    activePrefixes: ['/exams/sessions', '/exams/results', '/exams/candidates'],
  },
  {
    name: 'parents',
    group: 'academic',
    labelKey: 'nav.parents',
    icon: HeartHandshake,
    // E'lonlar yorlig'i uchun: faqat e'lon yuboruvchi (masalan sinf rahbari) ham kira oladi
    anyPermission: [
      PERMISSIONS.PARENTS_MANAGE,
      PERMISSIONS.PARENTS_ANNOUNCE,
      PERMISSIONS.PARENTS_ANNOUNCE_CLASS,
      PERMISSIONS.PARENTS_SURVEYS,
    ],
  },
  {
    name: 'finance-network',
    group: 'finance',
    labelKey: 'nav.financeNetwork',
    icon: Network,
    roles: ['superadmin'],
    financeModule: true,
    activePrefixes: ['/finance/network'],
  },
  {
    name: 'finance-overview',
    group: 'finance',
    labelKey: 'nav.financeOverview',
    icon: LayoutDashboard,
    permission: PERMISSIONS.FINANCE_VIEW,
    financeModule: true,
    activePrefixes: ['/finance/overview'],
  },
  {
    name: 'finance-cash',
    group: 'finance',
    labelKey: 'nav.financeCash',
    icon: Wallet,
    anyPermission: [...FINANCE_PERMISSIONS],
    financeModule: true,
    activePrefixes: ['/finance/cash', '/finance/students'],
  },
  {
    name: 'finance-debtors',
    group: 'finance',
    labelKey: 'nav.financeDebtors',
    icon: AlertCircle,
    permission: PERMISSIONS.FINANCE_VIEW,
    financeModule: true,
    activePrefixes: ['/finance/debtors'],
  },
  {
    name: 'finance-reports',
    group: 'finance',
    labelKey: 'nav.financeReports',
    icon: FileSpreadsheet,
    permission: PERMISSIONS.FINANCE_REPORTS,
    financeModule: true,
    activePrefixes: ['/finance/reports'],
  },
  {
    name: 'finance-contracts',
    group: 'finance',
    labelKey: 'nav.financeContracts',
    icon: FileText,
    permission: PERMISSIONS.FINANCE_VIEW,
    financeModule: true,
    activePrefixes: ['/finance/contracts'],
  },
  {
    name: 'finance-fee-plans',
    group: 'finance',
    labelKey: 'nav.financeFeePlans',
    icon: Tags,
    anyPermission: [PERMISSIONS.FINANCE_VIEW, PERMISSIONS.FINANCE_MANAGE],
    financeModule: true,
  },
  {
    name: 'my-activity',
    group: 'myWork',
    labelKey: 'nav.myActivity',
    icon: Activity,
    roles: ['teacher'],
  },
  {
    name: 'teacher-activity-network',
    group: 'academic',
    labelKey: 'nav.teacherActivityNetwork',
    icon: Network,
    roles: ['superadmin'],
  },
  {
    name: 'teacher-activity',
    group: 'academic',
    labelKey: 'nav.teacherActivity',
    icon: Activity,
    roles: ['superadmin', 'school_admin'],
    permission: PERMISSIONS.TEACHERS_ACTIVITY,
    activePrefixes: ['/teacher-activity'],
  },
  {
    name: 'leads',
    group: 'admission',
    labelKey: 'nav.leads',
    icon: Contact,
    roles: ['superadmin', 'school_admin'],
    permission: PERMISSIONS.LEADS_VIEW,
    leadsModule: true,
    activePrefixes: ['/leads'],
  },
  {
    name: 'lead-tasks',
    group: 'admission',
    labelKey: 'nav.leadTasks',
    icon: ListChecks,
    roles: ['superadmin', 'school_admin'],
    permission: PERMISSIONS.LEADS_VIEW,
    leadsModule: true,
    activePrefixes: ['/lead-tasks'],
  },
  {
    name: 'admission-events',
    group: 'admission',
    labelKey: 'nav.admissionEvents',
    icon: CalendarDays,
    roles: ['superadmin', 'school_admin'],
    permission: PERMISSIONS.LEADS_VIEW,
    leadsModule: true,
    activePrefixes: ['/admission-events'],
  },
  {
    name: 'lead-report',
    group: 'admission',
    labelKey: 'nav.leadReport',
    icon: BarChart3,
    roles: ['superadmin', 'school_admin'],
    permission: PERMISSIONS.LEADS_REPORTS,
    leadsModule: true,
    activePrefixes: ['/leads/report'],
  },
  {
    name: 'lead-report-network',
    group: 'admission',
    labelKey: 'nav.leadNetwork',
    icon: Network,
    roles: ['superadmin'],
    leadsNetwork: true,
    activePrefixes: ['/leads/network'],
  },
  {
    name: 'superadmins',
    group: 'system',
    labelKey: 'nav.superadmins',
    icon: Crown,
    roles: ['superadmin'],
  },
]

/**
 * Menyuda ko'rsatish tartibi (guruh ichida). NAV_ITEMS tartibi o'zgarmaydi,
 * chunki u "birinchi ruxsat etilgan sahifa" (bosh sahifa yo'naltirishi) uchun ishlatiladi.
 */
export const NAV_DISPLAY_ORDER: string[] = [
  'dashboard',
  'my-classes',
  'my-timetable',
  'my-scores',
  'my-activity',
  'classes',
  'timetable',
  'substitutions',
  'students',
  'parents',
  'teachers',
  'teacher-activity-network',
  'teacher-activity',
  'academic-years',
  'scoring',
  'grading',
  'journal',
  'homework',
  'scores-history',
  'attendance',
  'attendance-history',
  'ratings',
  'reports',
  'exam-tasks',
  'exam-questions',
  'exam-sessions',
  'finance-network',
  'finance-overview',
  'finance-cash',
  'finance-debtors',
  'finance-reports',
  'finance-contracts',
  'finance-fee-plans',
  'leads',
  'lead-tasks',
  'admission-events',
  'lead-report-network',
  'lead-report',
  'subjects',
  'behavior-types',
  'attendance-statuses',
  'schools',
  'school-admins',
  'settings',
  'audit-logs',
  'superadmins',
]
