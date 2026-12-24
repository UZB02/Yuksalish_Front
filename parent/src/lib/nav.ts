import type { Section } from './types'

export interface NavItem {
  id: string
  to: string
  icon: string
  labelKey: string
  /** bo'lim sozlamada o'chiq bo'lsa (404) element chiqmaydi */
  section?: Section
}

/** Pastki navigatsiya. Keyin yangi bo'lim (xabarlar, to'lov) qo'shish: shu ro'yxatga element qo'shish kifoya */
export const bottomNav: NavItem[] = [
  { id: 'home', to: '/', icon: 'home', labelKey: 'nav.home' },
  { id: 'grades', to: '/grades', icon: 'star', labelKey: 'nav.grades', section: 'grades' },
  {
    id: 'attendance',
    to: '/attendance',
    icon: 'calendar',
    labelKey: 'nav.attendance',
    section: 'attendance',
  },
  { id: 'menu', to: '/menu', icon: 'menu', labelKey: 'nav.menu' },
]

/** Menyu qatorlari (farzandga bog'liq bo'limlar) */
export const menuItems: NavItem[] = [
  {
    id: 'timetable',
    to: '/timetable',
    icon: 'clock',
    labelKey: 'menu.timetable',
    section: 'timetable',
  },
  {
    id: 'homework',
    to: '/homework',
    icon: 'book',
    labelKey: 'homework.title',
    section: 'homework',
  },
  { id: 'exams', to: '/exams', icon: 'doc', labelKey: 'menu.exams', section: 'exams' },
  {
    id: 'finance',
    to: '/finance',
    icon: 'wallet',
    labelKey: 'menu.finance',
    section: 'finance',
  },
  { id: 'events', to: '/events', icon: 'calendar', labelKey: 'menu.events', section: 'events' },
  { id: 'rating', to: '/rating', icon: 'trophy', labelKey: 'menu.rating', section: 'rating' },
  { id: 'conduct', to: '/conduct', icon: 'heart', labelKey: 'menu.conduct', section: 'conduct' },
  { id: 'homeroom', to: '/homeroom', icon: 'user', labelKey: 'menu.homeroom', section: 'homeroom' },
]

/** Menyu qatorlari (hisob) */
export const accountItems: NavItem[] = [
  { id: 'add-child', to: '/add-child', icon: 'plus', labelKey: 'menu.addChild' },
  { id: 'profile', to: '/profile', icon: 'cog', labelKey: 'menu.profile' },
]

/** Pastki navigatsiya ko'rinadigan yo'l nomlari (qolgan ichki sahifalarda "orqaga" tugmasi) */
export const TAB_ROUTES = ['home', 'grades', 'attendance', 'menu']
