import { createRouter, createWebHistory } from 'vue-router'
import { FINANCE_PERMISSIONS, PERMISSIONS } from '@/constants/permissions'
import { useAuthStore } from '@/stores/auth'
import { useSchoolContextStore } from '@/stores/school-context'
import { financeLanding, installGuards } from './guards'
import { installChunkErrorGuard } from './chunkReload'

const router = createRouter({
  history: createWebHistory(),
  scrollBehavior: () => ({ top: 0 }),
  routes: [
    {
      path: '/login',
      component: () => import('@/layouts/AuthLayout.vue'),
      meta: { public: true, guestOnly: true },
      children: [
        {
          path: '',
          name: 'login',
          component: () => import('@/views/auth/LoginView.vue'),
          meta: { public: true, guestOnly: true, titleKey: 'auth.title' },
        },
      ],
    },
    {
      path: '/forgot-password',
      component: () => import('@/layouts/AuthLayout.vue'),
      meta: { public: true, guestOnly: true },
      children: [
        {
          path: '',
          name: 'forgot-password',
          component: () => import('@/views/auth/ForgotPasswordView.vue'),
          meta: { public: true, guestOnly: true, titleKey: 'auth.forgot.title' },
        },
      ],
    },
    {
      // Ilova tarmoqsiz ochilganda: sessiya holati noma'lum, login'ga tashlamaymiz.
      path: '/offline',
      name: 'offline',
      component: () => import('@/views/errors/OfflineView.vue'),
      meta: { public: true, titleKey: 'pwa.offline.title' },
    },
    {
      path: '/',
      component: () => import('@/layouts/DashboardLayout.vue'),
      children: [
        {
          path: '',
          name: 'home',
          // Guard foydalanuvchining birinchi ruxsat etilgan sahifasiga yo'naltiradi.
          component: () => import('@/views/errors/ForbiddenView.vue'),
        },
        {
          path: 'dashboard',
          name: 'dashboard',
          component: () => import('@/views/dashboard/DashboardView.vue'),
          meta: { permission: PERMISSIONS.DASHBOARD_VIEW, titleKey: 'nav.dashboard' },
        },
        {
          path: 'my-classes',
          name: 'my-classes',
          component: () => import('@/views/teacher/MyClassesView.vue'),
          meta: { roles: ['teacher'], titleKey: 'nav.myClasses' },
        },
        {
          path: 'schools',
          name: 'schools',
          component: () => import('@/views/schools/SchoolsView.vue'),
          meta: { roles: ['superadmin'], titleKey: 'nav.schools' },
        },
        {
          path: 'school-admins',
          name: 'school-admins',
          component: () => import('@/views/school-admins/SchoolAdminsView.vue'),
          meta: { roles: ['superadmin'], titleKey: 'nav.schoolAdmins' },
        },
        {
          path: 'teacher-activity',
          name: 'teacher-activity',
          component: () => import('@/views/teacher-activity/ActivityTeachersView.vue'),
          // Superadmin maktab tanlamagan bo'lsa -> Barcha maktablar (`beforeEnter`: sabab finance bilan bir xil)
          beforeEnter: () => {
            const auth = useAuthStore()
            if (auth.isSuperadmin && !useSchoolContextStore().schoolId) {
              return { name: 'teacher-activity-network' }
            }
            return true
          },
          meta: {
            roles: ['superadmin', 'school_admin'],
            permission: PERMISSIONS.TEACHERS_ACTIVITY,
            titleKey: 'teacherActivity.title',
          },
        },
        {
          path: 'teacher-activity/network',
          name: 'teacher-activity-network',
          component: () => import('@/views/teacher-activity/ActivityNetworkView.vue'),
          meta: { roles: ['superadmin'], titleKey: 'teacherActivity.network.title' },
        },
        {
          path: 'teacher-activity/weeks',
          name: 'teacher-activity-weeks',
          component: () => import('@/views/teacher-activity/ActivityWeeksView.vue'),
          // Maktab tanlanmagan superadmin -> Barcha maktablar (asosiy sahifa bilan bir xil)
          beforeEnter: () => {
            const auth = useAuthStore()
            if (auth.isSuperadmin && !useSchoolContextStore().schoolId) {
              return { name: 'teacher-activity-network' }
            }
            return true
          },
          meta: {
            roles: ['superadmin', 'school_admin'],
            permission: PERMISSIONS.TEACHERS_ACTIVITY,
            titleKey: 'teacherActivity.tabs.weeks',
          },
        },
        {
          path: 'teacher-activity/warnings',
          name: 'teacher-activity-warnings',
          component: () => import('@/views/teacher-activity/WarningCandidatesView.vue'),
          meta: {
            roles: ['superadmin', 'school_admin'],
            permission: PERMISSIONS.TEACHERS_ACTIVITY,
            titleKey: 'teacherActivity.tabs.warnings',
          },
        },
        {
          path: 'teacher-activity/calendar',
          name: 'teacher-activity-calendar',
          component: () => import('@/views/teacher-activity/CalendarLeavesView.vue'),
          meta: {
            roles: ['superadmin', 'school_admin'],
            permission: PERMISSIONS.TEACHERS_ACTIVITY,
            titleKey: 'teacherActivity.tabs.calendar',
          },
        },
        {
          path: 'my-activity',
          name: 'my-activity',
          component: () => import('@/views/teacher-activity/MyActivityView.vue'),
          meta: { roles: ['teacher'], titleKey: 'teacherActivity.mine.title' },
        },
        {
          path: 'finance',
          // finance.view -> Umumiy; cash/approve -> Kassa; faqat reports -> Hisobotlar
          // superadmin maktab tanlamagan bo'lsa -> Barcha maktablar
          // `redirect` emas, `beforeEnter`: redirect global beforeEach (auth.init) dan OLDIN ishlaydi,
          // sahifa qayta yuklanganda foydalanuvchi hali yuklanmagan bo'lib noto'g'ri sahifaga yuborardi.
          component: { render: () => null },
          beforeEnter: () => {
            const auth = useAuthStore()
            if (auth.isSuperadmin && !useSchoolContextStore().schoolId) {
              return { name: 'finance-network' }
            }
            return { name: financeLanding(auth.hasPermission) }
          },
        },
        {
          path: 'finance/network',
          name: 'finance-network',
          component: () => import('@/views/finance/FinanceNetworkView.vue'),
          meta: {
            roles: ['superadmin'],
            financeModule: true,
            titleKey: 'finance.network.title',
          },
        },
        {
          path: 'finance/overview',
          name: 'finance-overview',
          component: () => import('@/views/finance/FinanceOverviewView.vue'),
          meta: {
            permission: PERMISSIONS.FINANCE_VIEW,
            financeModule: true,
            titleKey: 'finance.overview.title',
          },
        },
        {
          path: 'finance/debtors',
          name: 'finance-debtors',
          component: () => import('@/views/finance/DebtorsView.vue'),
          meta: {
            permission: PERMISSIONS.FINANCE_VIEW,
            financeModule: true,
            titleKey: 'finance.debtors.title',
          },
        },
        {
          path: 'finance/reports',
          name: 'finance-reports',
          component: () => import('@/views/finance/FinanceReportsView.vue'),
          meta: {
            permission: PERMISSIONS.FINANCE_REPORTS,
            financeModule: true,
            titleKey: 'finance.reports.title',
          },
        },
        {
          path: 'finance/cash',
          name: 'finance-cash',
          component: () => import('@/views/finance/CashView.vue'),
          meta: {
            anyPermission: [...FINANCE_PERMISSIONS],
            financeModule: true,
            titleKey: 'finance.cash.title',
          },
        },
        {
          path: 'finance/students/:id',
          name: 'finance-student',
          component: () => import('@/views/finance/StudentFinanceView.vue'),
          meta: {
            permission: PERMISSIONS.FINANCE_VIEW,
            financeModule: true,
            titleKey: 'finance.student.title',
          },
        },
        {
          path: 'finance/contracts',
          name: 'finance-contracts',
          component: () => import('@/views/finance/ContractsView.vue'),
          meta: {
            permission: PERMISSIONS.FINANCE_VIEW,
            financeModule: true,
            titleKey: 'finance.contracts.title',
          },
        },
        {
          path: 'finance/contracts/:id',
          name: 'finance-contract',
          component: () => import('@/views/finance/ContractView.vue'),
          meta: {
            permission: PERMISSIONS.FINANCE_VIEW,
            financeModule: true,
            titleKey: 'finance.contracts.pageTitle',
          },
        },
        {
          path: 'finance/fee-plans',
          name: 'finance-fee-plans',
          component: () => import('@/views/finance/FeePlansView.vue'),
          meta: {
            anyPermission: [PERMISSIONS.FINANCE_VIEW, PERMISSIONS.FINANCE_MANAGE],
            financeModule: true,
            titleKey: 'finance.plans.title',
          },
        },
        {
          path: 'leads',
          name: 'leads',
          component: () => import('@/views/leads/LeadsView.vue'),
          meta: {
            roles: ['superadmin', 'school_admin'],
            permission: PERMISSIONS.LEADS_VIEW,
            leadsModule: true,
            titleKey: 'leads.title',
          },
        },
        {
          path: 'leads/report',
          name: 'lead-report',
          component: () => import('@/views/leads/LeadReportView.vue'),
          meta: {
            roles: ['superadmin', 'school_admin'],
            permission: PERMISSIONS.LEADS_REPORTS,
            leadsModule: true,
            titleKey: 'leads.report.title',
          },
        },
        {
          // Superadmin: maktab tanlanmagan holatda barcha maktablar (maktab sozlamasi kerak emas)
          path: 'leads/network',
          name: 'lead-report-network',
          component: () => import('@/views/leads/LeadNetworkView.vue'),
          meta: { roles: ['superadmin'], titleKey: 'leads.network.title' },
        },
        {
          path: 'leads/:id',
          name: 'lead-profile',
          component: () => import('@/views/leads/LeadProfileView.vue'),
          meta: {
            roles: ['superadmin', 'school_admin'],
            permission: PERMISSIONS.LEADS_VIEW,
            leadsModule: true,
            titleKey: 'leads.profile.title',
          },
        },
        {
          path: 'lead-tasks',
          name: 'lead-tasks',
          component: () => import('@/views/leads/MyLeadTasksView.vue'),
          meta: {
            roles: ['superadmin', 'school_admin'],
            permission: PERMISSIONS.LEADS_VIEW,
            leadsModule: true,
            titleKey: 'leads.tasks.title',
          },
        },
        {
          path: 'admission-events',
          name: 'admission-events',
          component: () => import('@/views/events/EventsView.vue'),
          meta: {
            roles: ['superadmin', 'school_admin'],
            permission: PERMISSIONS.LEADS_VIEW,
            leadsModule: true,
            titleKey: 'leads.events.title',
          },
        },
        {
          path: 'admission-events/:id',
          name: 'admission-event',
          component: () => import('@/views/events/EventDetailView.vue'),
          meta: {
            roles: ['superadmin', 'school_admin'],
            permission: PERMISSIONS.LEADS_VIEW,
            leadsModule: true,
            titleKey: 'leads.events.page.title',
          },
        },
        {
          path: 'exams/questions',
          name: 'exam-questions',
          component: () => import('@/views/exams/ExamSubjectsView.vue'),
          meta: {
            anyPermission: [PERMISSIONS.EXAMS_QUESTIONS, PERMISSIONS.EXAMS_MANAGE],
            feature: 'exams',
            titleKey: 'nav.examQuestions',
          },
        },
        {
          path: 'exams/sessions',
          name: 'exam-sessions',
          component: () => import('@/views/exams/sessions/SessionsView.vue'),
          meta: {
            anyPermission: [PERMISSIONS.EXAMS_QUESTIONS, PERMISSIONS.EXAMS_MANAGE],
            feature: 'exams',
            teacherFeature: 'teacherQuizzes',
            titleKey: 'nav.examSessions',
          },
        },
        {
          // Eski havola: natijalar ro'yxati endi "Imtihonlar" sahifasidagi "O'tgan / Natijalar" bo'limi
          path: 'exams/results',
          name: 'exam-results-list',
          redirect: { name: 'exam-sessions', query: { tab: 'results' } },
        },
        {
          path: 'exams/tasks',
          name: 'exam-tasks',
          component: () => import('@/views/exams/sessions/MyExamTasksView.vue'),
          meta: {
            anyPermission: [PERMISSIONS.EXAMS_QUESTIONS, PERMISSIONS.EXAMS_MANAGE],
            feature: 'exams',
            titleKey: 'nav.examTasks',
          },
        },
        {
          path: 'exams/blocks/:sessionId/:blockId',
          name: 'exam-my-block',
          component: () => import('@/views/exams/sessions/MyBlockView.vue'),
          meta: {
            anyPermission: [PERMISSIONS.EXAMS_QUESTIONS, PERMISSIONS.EXAMS_MANAGE],
            feature: 'exams',
            titleKey: 'examBlocks.myBlock.title',
          },
        },
        {
          path: 'exams/sessions/new',
          name: 'exam-session-new',
          component: () => import('@/views/exams/sessions/SessionWizardView.vue'),
          meta: {
            anyPermission: [PERMISSIONS.EXAMS_QUESTIONS, PERMISSIONS.EXAMS_MANAGE],
            feature: 'exams',
            titleKey: 'examSessions.wizard.title',
          },
        },
        {
          path: 'exams/sessions/:id/edit',
          name: 'exam-session-edit',
          component: () => import('@/views/exams/sessions/SessionWizardView.vue'),
          meta: {
            anyPermission: [PERMISSIONS.EXAMS_QUESTIONS, PERMISSIONS.EXAMS_MANAGE],
            feature: 'exams',
            titleKey: 'examSessions.wizard.title',
          },
        },
        {
          path: 'exams/sessions/:id/results',
          name: 'exam-session-results',
          component: () => import('@/views/exams/sessions/ExamResultsView.vue'),
          meta: {
            anyPermission: [PERMISSIONS.EXAMS_QUESTIONS, PERMISSIONS.EXAMS_MANAGE],
            feature: 'exams',
            titleKey: 'examResults.title',
          },
        },
        {
          path: 'exams/sessions/:id/review/:blockId',
          name: 'exam-block-review',
          component: () => import('@/views/exams/sessions/BlockReviewView.vue'),
          meta: {
            permission: PERMISSIONS.EXAMS_MANAGE,
            feature: 'exams',
            titleKey: 'examFlow.review.pageTitle',
          },
        },
        {
          path: 'exams/sessions/:id',
          name: 'exam-session',
          component: () => import('@/views/exams/sessions/SessionDetailView.vue'),
          meta: {
            anyPermission: [PERMISSIONS.EXAMS_QUESTIONS, PERMISSIONS.EXAMS_MANAGE],
            feature: 'exams',
            titleKey: 'nav.examSessions',
          },
        },
        {
          path: 'exams/candidates',
          name: 'exam-candidates',
          component: () => import('@/views/exams/sessions/CandidatesView.vue'),
          meta: {
            permission: PERMISSIONS.EXAMS_MANAGE,
            feature: 'exams',
            titleKey: 'nav.examCandidates',
          },
        },
        {
          path: 'exams/subjects/:subjectId',
          name: 'exam-subject',
          component: () => import('@/views/exams/SubjectTopicsView.vue'),
          meta: {
            anyPermission: [PERMISSIONS.EXAMS_QUESTIONS, PERMISSIONS.EXAMS_MANAGE],
            feature: 'exams',
            titleKey: 'exams.topics.pageTitle',
          },
        },
        {
          path: 'exams/topics/:topicId',
          name: 'exam-topic',
          component: () => import('@/views/exams/QuestionsView.vue'),
          meta: {
            anyPermission: [PERMISSIONS.EXAMS_QUESTIONS, PERMISSIONS.EXAMS_MANAGE],
            feature: 'exams',
            titleKey: 'exams.questions.title',
          },
        },
        {
          path: 'exams/questions/new',
          name: 'exam-question-create',
          component: () => import('@/views/exams/QuestionEditorView.vue'),
          meta: {
            anyPermission: [PERMISSIONS.EXAMS_QUESTIONS, PERMISSIONS.EXAMS_MANAGE],
            feature: 'exams',
            titleKey: 'exams.editor.createTitle',
          },
        },
        {
          path: 'exams/questions/import',
          name: 'exam-question-import',
          component: () => import('@/views/exams/QuestionImportView.vue'),
          meta: {
            anyPermission: [PERMISSIONS.EXAMS_QUESTIONS, PERMISSIONS.EXAMS_MANAGE],
            feature: 'exams',
            titleKey: 'exams.import.title',
          },
        },
        {
          path: 'exams/questions/:id/edit',
          name: 'exam-question-edit',
          component: () => import('@/views/exams/QuestionEditorView.vue'),
          meta: {
            anyPermission: [PERMISSIONS.EXAMS_QUESTIONS, PERMISSIONS.EXAMS_MANAGE],
            feature: 'exams',
            titleKey: 'exams.editor.editTitle',
          },
        },
        {
          path: 'superadmins',
          name: 'superadmins',
          component: () => import('@/views/superadmins/SuperadminsView.vue'),
          meta: { roles: ['superadmin'], titleKey: 'nav.superadmins' },
        },
        {
          path: 'academic-years',
          name: 'academic-years',
          component: () => import('@/views/academic-years/AcademicYearsView.vue'),
          meta: {
            roles: ['superadmin', 'school_admin'],
            permission: PERMISSIONS.CLASSES_MANAGE,
            titleKey: 'nav.academicYears',
          },
        },
        {
          path: 'classes',
          name: 'classes',
          component: () => import('@/views/classes/ClassesView.vue'),
          meta: {
            roles: ['superadmin', 'school_admin'],
            anyPermission: [PERMISSIONS.CLASSES_MANAGE, PERMISSIONS.STUDENTS_VIEW],
            titleKey: 'nav.classes',
          },
        },
        {
          path: 'classes/new',
          name: 'class-create',
          component: () => import('@/views/classes/ClassFormView.vue'),
          meta: {
            roles: ['superadmin', 'school_admin'],
            permission: PERMISSIONS.CLASSES_MANAGE,
            titleKey: 'classes.add',
          },
        },
        {
          path: 'classes/:id/edit',
          name: 'class-edit',
          component: () => import('@/views/classes/ClassFormView.vue'),
          meta: {
            roles: ['superadmin', 'school_admin'],
            permission: PERMISSIONS.CLASSES_MANAGE,
            titleKey: 'classes.edit',
          },
        },
        {
          path: 'classes/:id',
          name: 'class-detail',
          component: () => import('@/views/classes/ClassDetailView.vue'),
          meta: {
            anyPermission: [
              PERMISSIONS.CLASSES_MANAGE,
              PERMISSIONS.STUDENTS_VIEW,
              PERMISSIONS.SCORES_CREATE,
            ],
            titleKey: 'nav.classes',
          },
        },
        {
          path: 'classes/:id/scoring',
          name: 'class-scoring',
          component: () => import('@/views/scoring/ScoringView.vue'),
          meta: {
            anyPermission: [PERMISSIONS.SCORES_CREATE, PERMISSIONS.SCORES_EDIT],
            titleKey: 'scoring.title',
          },
        },
        {
          path: 'scoring',
          name: 'scoring',
          component: () => import('@/views/teacher/MyClassesView.vue'),
          meta: {
            roles: ['superadmin', 'school_admin'],
            anyPermission: [PERMISSIONS.SCORES_CREATE, PERMISSIONS.SCORES_EDIT],
            titleKey: 'nav.scoring',
          },
        },
        {
          path: 'grading',
          name: 'grading',
          component: () => import('@/views/grading/GradingView.vue'),
          meta: {
            anyPermission: [PERMISSIONS.GRADES_CREATE, PERMISSIONS.GRADES_EDIT],
            titleKey: 'nav.grading',
          },
        },
        {
          path: 'journal',
          name: 'journal',
          component: () => import('@/views/journal/JournalView.vue'),
          meta: {
            anyPermission: [
              PERMISSIONS.GRADES_CREATE,
              PERMISSIONS.GRADES_EDIT,
              PERMISSIONS.REPORTS_VIEW,
            ],
            titleKey: 'nav.journal',
          },
        },
        {
          path: 'homework',
          name: 'homework',
          component: () => import('@/views/homework/HomeworkView.vue'),
          meta: {
            anyPermission: [PERMISSIONS.HOMEWORK_CREATE, PERMISSIONS.HOMEWORK_VIEW],
            titleKey: 'nav.homework',
          },
        },
        {
          path: 'my-scores',
          name: 'my-scores',
          component: () => import('@/views/scores/MyScoresView.vue'),
          meta: {
            roles: ['teacher'],
            permission: PERMISSIONS.SCORES_CREATE,
            titleKey: 'nav.myScores',
          },
        },
        {
          path: 'scores',
          name: 'scores-history',
          component: () => import('@/views/scores/MyScoresView.vue'),
          meta: {
            roles: ['superadmin', 'school_admin'],
            anyPermission: [
              PERMISSIONS.REPORTS_VIEW,
              PERMISSIONS.SCORES_EDIT,
              PERMISSIONS.STUDENTS_VIEW,
            ],
            titleKey: 'nav.scoresHistory',
          },
        },
        {
          path: 'students/:id',
          name: 'student-profile',
          component: () => import('@/views/students/StudentProfileView.vue'),
          meta: {
            anyPermission: [
              PERMISSIONS.STUDENTS_VIEW,
              PERMISSIONS.STUDENTS_MANAGE,
              PERMISSIONS.SCORES_CREATE,
              PERMISSIONS.SCORES_EDIT,
              PERMISSIONS.GRADES_CREATE,
              PERMISSIONS.REPORTS_VIEW,
            ],
            titleKey: 'nav.students',
          },
        },
        {
          path: 'ratings',
          name: 'ratings',
          component: () => import('@/views/ratings/RatingsView.vue'),
          meta: { anyPermission: [PERMISSIONS.REPORTS_VIEW], titleKey: 'nav.ratings' },
        },
        {
          path: 'reports',
          name: 'reports',
          component: () => import('@/views/reports/ReportsView.vue'),
          meta: { anyPermission: [PERMISSIONS.REPORTS_VIEW], titleKey: 'nav.reports' },
        },
        {
          path: 'audit-logs',
          name: 'audit-logs',
          component: () => import('@/views/audit/AuditLogView.vue'),
          meta: { anyPermission: [PERMISSIONS.AUDIT_VIEW], titleKey: 'nav.audit' },
        },
        {
          path: 'classes/:id/attendance',
          name: 'class-attendance',
          component: () => import('@/views/attendance/AttendanceView.vue'),
          meta: {
            anyPermission: [PERMISSIONS.ATTENDANCE_TAKE, PERMISSIONS.ATTENDANCE_EDIT],
            titleKey: 'attendance.title',
          },
        },
        {
          path: 'attendance',
          name: 'attendance',
          component: () => import('@/views/teacher/MyClassesView.vue'),
          meta: {
            anyPermission: [PERMISSIONS.ATTENDANCE_TAKE, PERMISSIONS.ATTENDANCE_VIEW],
            titleKey: 'nav.attendance',
          },
        },
        {
          path: 'attendance/history',
          name: 'attendance-history',
          component: () => import('@/views/attendance/AttendanceHistoryView.vue'),
          meta: {
            anyPermission: [PERMISSIONS.ATTENDANCE_VIEW, PERMISSIONS.ATTENDANCE_TAKE],
            titleKey: 'nav.attendanceHistory',
          },
        },
        {
          path: 'attendance-statuses',
          name: 'attendance-statuses',
          component: () => import('@/views/attendance-statuses/AttendanceStatusesView.vue'),
          meta: { roles: ['superadmin'], titleKey: 'nav.attendanceStatuses' },
        },
        {
          path: 'behavior-types',
          name: 'behavior-types',
          component: () => import('@/views/behavior-types/BehaviorTypesView.vue'),
          meta: { roles: ['superadmin'], titleKey: 'nav.behaviorTypes' },
        },
        {
          path: 'subjects',
          name: 'subjects',
          component: () => import('@/views/subjects/SubjectsView.vue'),
          meta: {
            roles: ['superadmin', 'school_admin'],
            permission: PERMISSIONS.SUBJECTS_MANAGE,
            titleKey: 'nav.subjects',
          },
        },
        {
          path: 'settings',
          name: 'settings',
          component: () => import('@/views/settings/SettingsView.vue'),
          meta: {
            roles: ['superadmin', 'school_admin'],
            // Tablar (visibleSettingsTabs) bilan bir xil: kamida bitta tab ko'rinsa kiradi
            anyPermission: [
              PERMISSIONS.ATTENDANCE_SETTINGS,
              PERMISSIONS.EXAMS_MANAGE,
              PERMISSIONS.LEADS_MANAGE,
            ],
            titleKey: 'nav.settings',
            narrow: true,
          },
        },
        {
          path: 'students',
          name: 'students',
          component: () => import('@/views/students/StudentsView.vue'),
          meta: {
            anyPermission: [PERMISSIONS.STUDENTS_VIEW, PERMISSIONS.STUDENTS_MANAGE],
            titleKey: 'nav.students',
          },
        },
        {
          path: 'parents',
          name: 'parents',
          component: () => import('@/views/parents/ParentsView.vue'),
          meta: {
            anyPermission: [
              PERMISSIONS.PARENTS_MANAGE,
              PERMISSIONS.PARENTS_ANNOUNCE,
              PERMISSIONS.PARENTS_ANNOUNCE_CLASS,
              PERMISSIONS.PARENTS_SURVEYS,
            ],
            titleKey: 'nav.parents',
          },
        },
        {
          path: 'teachers',
          name: 'teachers',
          component: () => import('@/views/teachers/TeachersView.vue'),
          meta: {
            roles: ['superadmin', 'school_admin'],
            permission: PERMISSIONS.TEACHERS_MANAGE,
            titleKey: 'nav.teachers',
          },
        },
        {
          path: 'teachers/:id',
          name: 'teacher-detail',
          component: () => import('@/views/teachers/TeacherDetailView.vue'),
          meta: {
            roles: ['superadmin', 'school_admin'],
            permission: PERMISSIONS.TEACHERS_MANAGE,
            titleKey: 'nav.teachers',
          },
        },
        {
          path: 'timetable',
          name: 'timetable',
          component: () => import('@/views/timetable/TimetableHomeView.vue'),
          meta: {
            anyPermission: [PERMISSIONS.TIMETABLE_VIEW, PERMISSIONS.TIMETABLE_MANAGE],
            titleKey: 'nav.timetable',
          },
        },
        {
          // Sinf jadvali: ko'rish huquqini server tekshiradi (o'qituvchi o'z sinflarini ruxsatsiz ham ko'radi)
          path: 'timetable/classes/:id',
          name: 'class-timetable',
          component: () => import('@/views/timetable/ClassTimetableView.vue'),
          meta: { titleKey: 'nav.timetable' },
        },
        {
          path: 'timetable/teachers/:id',
          name: 'teacher-timetable',
          component: () => import('@/views/timetable/TimetableTeacherView.vue'),
          meta: {
            anyPermission: [PERMISSIONS.TIMETABLE_VIEW, PERMISSIONS.TIMETABLE_MANAGE],
            titleKey: 'nav.timetable',
          },
        },
        {
          path: 'substitutions',
          name: 'substitutions',
          component: () => import('@/views/timetable/SubstitutionsView.vue'),
          meta: { permission: PERMISSIONS.TIMETABLE_SUBSTITUTE, titleKey: 'nav.substitutions' },
        },
        {
          path: 'my-timetable',
          name: 'my-timetable',
          component: () => import('@/views/timetable/MyTimetableView.vue'),
          meta: { roles: ['teacher'], titleKey: 'nav.myTimetable' },
        },
        {
          path: 'profile',
          name: 'profile',
          component: () => import('@/views/profile/ProfileView.vue'),
          meta: { titleKey: 'nav.profile', narrow: true },
        },
        {
          path: 'forbidden',
          name: 'forbidden',
          component: () => import('@/views/errors/ForbiddenView.vue'),
          meta: { titleKey: 'errors.forbiddenTitle' },
        },
      ],
    },
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      component: () => import('@/views/errors/NotFoundView.vue'),
      meta: { public: true, titleKey: 'errors.notFoundTitle' },
    },
  ],
})

installGuards(router)
installChunkErrorGuard(router)

export default router
