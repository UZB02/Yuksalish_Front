import { dayMonth, mondayOf, toYmd, todayTashkent, weekdayIndex } from './dates'
import type { Announcement } from './types'

type T = (key: string, named?: Record<string, unknown>) => string

/** Toshkent vaqti: HH:MM */
export function hhmm(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Tashkent',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso))
}

export type AnnGroup = 'today' | 'week' | 'earlier'

export function groupOf(createdAt: string, now = new Date()): AnnGroup {
  const day = toYmd(createdAt)
  const today = todayTashkent(now)
  if (day === today) return 'today'
  return day >= mondayOf(today) ? 'week' : 'earlier'
}

/** Guruhlarga bo'ladi (tartib saqlanadi, bo'sh guruhlar tushiriladi) */
export function groupAnnouncements(
  items: Announcement[],
  now = new Date(),
): { group: AnnGroup; items: Announcement[] }[] {
  const order: AnnGroup[] = ['today', 'week', 'earlier']
  const map = new Map<AnnGroup, Announcement[]>(order.map((g) => [g, []]))
  for (const a of items) map.get(groupOf(a.createdAt, now))!.push(a)
  return order.filter((g) => map.get(g)!.length).map((g) => ({ group: g, items: map.get(g)! }))
}

/** Ro'yxatdagi vaqt: bugun HH:MM, shu hafta "Du, 8 dekabr", avvalroq "25 noyabr" */
export function listTime(a: Pick<Announcement, 'createdAt'>, t: T, now = new Date()): string {
  const g = groupOf(a.createdAt, now)
  if (g === 'today') return hhmm(a.createdAt)
  const day = toYmd(a.createdAt)
  if (g === 'week') return `${t(`weekdaysShort.${weekdayIndex(day)}`)}, ${dayMonth(day, t)}`
  return dayMonth(day, t)
}

/** "10 dekabr, 14:20" */
export function fullTime(iso: string, t: T): string {
  return `${dayMonth(toYmd(iso), t)}, ${hhmm(iso)}`
}

/** Muallif: "Maktab ma'muriyati" / "Sinf rahbari" */
export const authorLabel = (a: Pick<Announcement, 'author'>, t: T) =>
  t(a.author === 'homeroom' ? 'ann.authorHomeroom' : 'ann.authorAdmin')

/** Kimga: "Butun maktab" / "7-A" / "Ali uchun" */
export function audienceLabel(a: Pick<Announcement, 'audience'>, t: T): string {
  const { type, classNames, children } = a.audience
  if (type === 'school') return t('ann.wholeSchool')
  if (type === 'classes' && classNames.length) return classNames.join(', ')
  if (children.length) return t('ann.forChildren', { names: children.join(', ') })
  return ''
}
