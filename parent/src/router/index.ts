import {
  createRouter,
  createWebHistory,
  type RouteLocationNormalized,
  type RouteRecordRaw,
} from 'vue-router'
import { initSession, session } from '@/stores/session'

declare module 'vue-router' {
  interface RouteMeta {
    /** faqat kirmaganlar uchun (kirish, faollashtirish) */
    guest?: boolean
    /** hamma uchun ochiq (shartlar) */
    open?: boolean
    /** sarlavha kaliti (ichki sahifalar) */
    title?: string
  }
}

export const routes: RouteRecordRaw[] = [
  {
    path: '/login',
    name: 'login',
    component: () => import('@/views/LoginView.vue'),
    meta: { guest: true },
  },
  {
    path: '/activate',
    name: 'activate',
    component: () => import('@/views/ActivateView.vue'),
    meta: { guest: true },
  },
  {
    path: '/terms',
    name: 'terms',
    component: () => import('@/views/TermsView.vue'),
    meta: { open: true, title: 'terms.title' },
  },
  {
    path: '/install',
    name: 'install',
    component: () => import('@/views/InstallView.vue'),
    meta: { open: true, title: 'install.title' },
  },
  {
    path: '/',
    component: () => import('@/components/AppShell.vue'),
    children: [
      { path: '', name: 'home', component: () => import('@/views/HomeView.vue') },
      { path: 'grades', name: 'grades', component: () => import('@/views/GradesView.vue') },
      {
        path: 'grades/:subjectId',
        name: 'grade-subject',
        component: () => import('@/views/GradeSubjectView.vue'),
        meta: { title: 'grades.subject' },
      },
      {
        path: 'report-card',
        name: 'report-card',
        component: () => import('@/views/ReportCardView.vue'),
        meta: { title: 'report.title' },
      },
      {
        path: 'attendance',
        name: 'attendance',
        component: () => import('@/views/AttendanceView.vue'),
      },
      {
        path: 'finance',
        name: 'finance',
        component: () => import('@/views/FinanceView.vue'),
        meta: { title: 'menu.finance' },
      },
      { path: 'menu', name: 'menu', component: () => import('@/views/MenuView.vue') },
      {
        path: 'announcements',
        name: 'announcements',
        component: () => import('@/views/AnnouncementsView.vue'),
        meta: { title: 'ann.title' },
      },
      {
        path: 'announcements/:id',
        name: 'announcement',
        component: () => import('@/views/AnnouncementView.vue'),
        meta: { title: 'ann.one' },
      },
      {
        path: 'events',
        name: 'events',
        component: () => import('@/views/EventsView.vue'),
        meta: { title: 'events.title' },
      },
      {
        path: 'events/:id',
        name: 'event',
        component: () => import('@/views/EventView.vue'),
        meta: { title: 'events.one' },
      },
      {
        path: 'surveys',
        name: 'surveys',
        component: () => import('@/views/SurveysView.vue'),
        meta: { title: 'surveys.title' },
      },
      {
        path: 'surveys/:id',
        name: 'survey',
        component: () => import('@/views/SurveyView.vue'),
        meta: { title: 'surveys.title' },
      },
      {
        path: 'homework',
        name: 'homework',
        component: () => import('@/views/HomeworkView.vue'),
        meta: { title: 'homework.title' },
      },
      {
        path: 'timetable',
        name: 'timetable',
        component: () => import('@/views/TimetableView.vue'),
        meta: { title: 'menu.timetable' },
      },
      {
        path: 'exams',
        name: 'exams',
        component: () => import('@/views/ExamsView.vue'),
        meta: { title: 'menu.exams' },
      },
      {
        path: 'exams/:attemptId',
        name: 'exam',
        component: () => import('@/views/ExamView.vue'),
        meta: { title: 'exams.result' },
      },
      {
        path: 'rating',
        name: 'rating',
        component: () => import('@/views/RatingView.vue'),
        meta: { title: 'menu.rating' },
      },
      {
        path: 'conduct',
        name: 'conduct',
        component: () => import('@/views/ConductView.vue'),
        meta: { title: 'menu.conduct' },
      },
      {
        path: 'homeroom',
        name: 'homeroom',
        component: () => import('@/views/HomeroomView.vue'),
        meta: { title: 'menu.homeroom' },
      },
      {
        path: 'add-child',
        name: 'add-child',
        component: () => import('@/views/AddChildView.vue'),
        meta: { title: 'menu.addChild' },
      },
      {
        path: 'profile',
        name: 'profile',
        component: () => import('@/views/ProfileView.vue'),
        meta: { title: 'menu.profile' },
      },
    ],
  },
  { path: '/:pathMatch(.*)*', redirect: '/' },
]

/** Sof qaror funksiyasi (testlanadi): qayerga yo'naltirish kerak (null = qoldirish) */
export function guardDecision(
  to: Pick<RouteLocationNormalized, 'meta' | 'fullPath'>,
  authed: boolean,
): string | null {
  if (to.meta.open) return null
  if (to.meta.guest) return authed ? '/' : null
  return authed ? null : '/login'
}

export const router = createRouter({ history: createWebHistory(), routes })

router.beforeEach(async (to) => {
  if (!session.ready) await initSession()
  const target = guardDecision(to, !!session.parent)
  return target ?? true
})
