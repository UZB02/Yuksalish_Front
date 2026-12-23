import { hhmm } from './announcements'
import { dayMonth, parseYmd, toYmd, weekdayDayMonth } from './dates'
import type { ParentEvent, RsvpAnswer } from './types'

type T = (key: string, named?: Record<string, unknown>) => string
export type EventTag = 'wait' | 'yes' | 'no' | 'cancelled'

/** Holat belgilari: bekor > javob kutilmoqda > berilgan javob(lar). Javob so'ralmasa belgi yo'q */
export function eventTags(e: ParentEvent): EventTag[] {
  if (e.status === 'cancelled') return ['cancelled']
  if (!e.rsvp) return []
  if (e.canAnswer && e.children.some((c) => !c.answer)) return ['wait']
  return (['yes', 'no'] as RsvpAnswer[]).filter((a) => e.children.some((c) => c.answer === a))
}

export const tagClass: Record<EventTag, string> = {
  wait: 'bg-warn/15 text-warn',
  yes: 'bg-ok/15 text-ok',
  no: 'bg-muted text-fg-soft',
  cancelled: 'bg-bad/10 text-bad',
}

export const dateTile = (e: Pick<ParentEvent, 'startsAt'>, t: T) => {
  const { m, d } = parseYmd(toYmd(e.startsAt))
  return { day: d, month: t(`monthsShort.${m - 1}`) }
}

/** "Shanba, 10:00 · 204-xona" */
export const whenWhere = (e: ParentEvent, t: T) =>
  [`${weekdayDayMonth(toYmd(e.startsAt), t).split(',')[0]}, ${hhmm(e.startsAt)}`, e.place]
    .filter(Boolean)
    .join(' · ')

/** "Shanba, 27 dekabr · 10:00–11:30" (ko'p kunlik bo'lsa tugash sanasi ham) */
export function eventSpan(e: ParentEvent, t: T): string {
  const from = toYmd(e.startsAt)
  const to = toYmd(e.endsAt)
  const head = `${weekdayDayMonth(from, t)} · ${hhmm(e.startsAt)}`
  return from === to
    ? `${head}–${hhmm(e.endsAt)}`
    : `${head} – ${dayMonth(to, t)}, ${hhmm(e.endsAt)}`
}

/** Javob yopiq bo'lsa sababi (i18n kaliti) */
export function closedReason(e: ParentEvent, now = Date.now()): string {
  if (e.status === 'cancelled') return 'events.closedCancelled'
  if (e.past || new Date(e.startsAt).getTime() <= now) return 'events.closedStarted'
  return 'events.closedDeadline'
}
