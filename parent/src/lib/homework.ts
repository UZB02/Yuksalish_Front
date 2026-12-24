import { addDays, parseYmd, weekdayDayMonth } from './dates'
import type { HomeworkItem } from './types'

type T = (key: string, named?: Record<string, unknown>) => string

export const HOMEWORK_PREVIEW = 40

export const clip = (s: string, n = HOMEWORK_PREVIEW) => {
  const one = s.replace(/\s+/g, ' ').trim()
  return one.length > n ? `${one.slice(0, n).trimEnd()}…` : one
}

export const shortDate = (s: string, t: T) => {
  const { m, d } = parseYmd(s)
  return `${d} ${t(`monthsShort.${m - 1}`)}`
}

/** "23–28 dek" yoki "29 dek – 3 yan" (Du–Sh) */
export function weekRange(monday: string, t: T): string {
  const sat = addDays(monday, 5)
  return parseYmd(monday).m === parseYmd(sat).m
    ? `${parseYmd(monday).d}–${shortDate(sat, t)}`
    : `${shortDate(monday, t)} – ${shortDate(sat, t)}`
}

/** "Ertaga · Payshanba, 25 dekabr" */
export function dayHeading(date: string, today: string, t: T): string {
  const base = weekdayDayMonth(date, t)
  if (date === today) return `${t('homework.today')} · ${base}`
  if (date === addDays(today, 1)) return `${t('homework.tomorrow')} · ${base}`
  return base
}

/** Topshirish muddati bo'yicha guruhlash (server tartiblab beradi) */
export function groupByDue(items: HomeworkItem[]) {
  const by = new Map<string, HomeworkItem[]>()
  for (const i of items) by.set(i.dueDate, [...(by.get(i.dueDate) ?? []), i])
  return [...by].sort(([a], [b]) => a.localeCompare(b)).map(([date, list]) => ({ date, list }))
}

export const fileSize = (n: number) =>
  n >= 1024 * 1024
    ? `${(n / 1024 / 1024).toFixed(1)} MB`
    : `${Math.max(1, Math.round(n / 1024))} KB`
