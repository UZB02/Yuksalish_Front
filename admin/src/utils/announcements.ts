import type { Announcement, AnnouncementStats } from '@/api/types'

export const ANNOUNCE_TITLE_MAX = 120
export const ANNOUNCE_BODY_MAX = 2000

/** Sana (yyyy-mm-dd) -> shu kunning oxiri, Toshkent vaqti (UTC+5, yozgi vaqt yo'q). Bo'sh = muddatsiz */
export function expiresAtFromDate(date: string): string | null {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date}T23:59:59+05:00` : null
}

/** Butun foiz; maxraj 0 bo'lsa null */
export function pct(part: number, total: number): number | null {
  return total > 0 ? Math.round((part / total) * 100) : null
}

export interface AnnouncementKpis {
  sentMonth: number
  avgRead: number | null
  noTelegram: number | null
}

/**
 * Ko'rsatkichlar yuklangan ro'yxatdan hisoblanadi (backend alohida KPI bermaydi):
 * qaytarib olinmaganlar, shu oyda (mahalliy vaqt) yuborilganlar bo'yicha. Foizlar oluvchilar soni bo'yicha
 * vaznlanadi (jami o'qigan / jami oluvchi).
 */
export function announcementKpis(items: Announcement[], now: Date = new Date()): AnnouncementKpis {
  const live = items.filter((a) => a.status !== 'withdrawn')
  const month = live.filter((a) => {
    const d = new Date(a.createdAt)
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()
  })
  const sum = (key: keyof AnnouncementStats) => month.reduce((n, a) => n + a.stats[key], 0)
  const recipients = sum('recipients')
  return {
    sentMonth: month.length,
    avgRead: pct(sum('read'), recipients),
    noTelegram: pct(sum('noTelegram'), recipients),
  }
}

/** "Yuborilmoqda" e'lon bormi: shu holat 5 s da bir yangilanadi */
export const hasSending = (items: Pick<Announcement, 'status'>[]): boolean =>
  items.some((a) => a.status === 'sending')

type Translate = (key: string, named?: Record<string, unknown>) => string

/** Kimga: "Butun maktab" / "7-A, 7-B" / "12 ta o'quvchi" */
export function audienceLabel(a: Pick<Announcement, 'audience'>, t: Translate): string {
  const { type, classes, studentCount } = a.audience
  if (type === 'school') return t('parents.announcements.audienceType.school')
  if (type === 'students') {
    return t('parents.announcements.audienceStudents', { n: studentCount ?? 0 })
  }
  return classes.map((c) => c.name ?? '?').join(', ')
}

export function statusTone(s: Announcement['status']): 'warning' | 'success' | 'neutral' {
  if (s === 'sending') return 'warning'
  if (s === 'sent') return 'success'
  return 'neutral'
}
