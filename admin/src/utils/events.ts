import type { AdmissionEvent, EventSlot, EventType, RegStatus } from '@/api/admissionEvents.api'

/** Tadbirlar doim Asia/Tashkent (UTC+5, yozgi vaqt yo'q; OFFSET_MS) vaqtida ko'rsatiladi va kiritiladi */

const OFFSET_MS = 5 * 3_600_000
const p2 = (n: number) => String(n).padStart(2, '0')

const MONTHS = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek']
const WEEKDAYS = ['yakshanba', 'dushanba', 'seshanba', 'chorshanba', 'payshanba', 'juma', 'shanba']

/** Tashkent devor soati ko'rinishidagi qismlar (UTC maydonlari siljitilgan sanadan olinadi) */
function parts(iso: string) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  const s = new Date(d.getTime() + OFFSET_MS)
  return {
    y: s.getUTCFullYear(),
    m: s.getUTCMonth(),
    d: s.getUTCDate(),
    wd: s.getUTCDay(),
    hh: s.getUTCHours(),
    mm: s.getUTCMinutes(),
  }
}

/** 10:00 */
export function evTime(iso: string): string {
  const x = parts(iso)
  return x ? `${p2(x.hh)}:${p2(x.mm)}` : ''
}

/** 21-dek, shanba */
export function evDay(iso: string): string {
  const x = parts(iso)
  return x ? `${x.d}-${MONTHS[x.m]}, ${WEEKDAYS[x.wd]}` : ''
}

/** 21-dek · 10:00 */
export function evDateTime(iso: string): string {
  const x = parts(iso)
  return x ? `${x.d}-${MONTHS[x.m]} · ${p2(x.hh)}:${p2(x.mm)}` : ''
}

/** Tadbir sarlavhasi uchun: "21-dek, shanba · 10:00" yoki "24-dek · 11:30–12:15" */
export function evWhen(startsAt: string, endsAt: string | null): string {
  const s = parts(startsAt)
  if (!s) return ''
  const base = `${s.d}-${MONTHS[s.m]}, ${WEEKDAYS[s.wd]} · ${p2(s.hh)}:${p2(s.mm)}`
  if (!endsAt) return base
  const e = parts(endsAt)
  if (!e) return base
  const sameDay = e.y === s.y && e.m === s.m && e.d === s.d
  return sameDay ? `${base}–${p2(e.hh)}:${p2(e.mm)}` : `${base} — ${evDateTime(endsAt)}`
}

/** `datetime-local` qiymati (Tashkent devor soati) -> ISO (+05:00 bilan). Noto'g'ri bo'lsa null */
export function tashkentToIso(local: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) return null
  const d = new Date(`${local}:00+05:00`)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

/** ISO -> `datetime-local` qiymati (Tashkent) */
export function isoToTashkentLocal(iso: string | null | undefined): string {
  if (!iso) return ''
  const x = parts(iso)
  return x ? `${x.y}-${p2(x.m + 1)}-${p2(x.d)}T${p2(x.hh)}:${p2(x.mm)}` : ''
}

/** Bugungi Tashkent sanasi YYYY-MM-DD (`dayShift` kun siljitish) */
export function tashkentDate(now: Date = new Date(), dayShift = 0): string {
  const s = new Date(now.getTime() + OFFSET_MS + dayShift * 86_400_000)
  return `${s.getUTCFullYear()}-${p2(s.getUTCMonth() + 1)}-${p2(s.getUTCDate())}`
}

export const hasSlots = (e: Pick<AdmissionEvent, 'type' | 'slots'>) =>
  e.type !== 'open_day' && e.slots.length > 0

/** Umumiy sig'im: slotlar yig'indisi, bo'lmasa `capacity`; null = cheklanmagan */
export function totalCapacity(e: Pick<AdmissionEvent, 'capacity' | 'slots'>): number | null {
  if (e.slots.length) return e.slots.reduce((s, x) => s + x.capacity, 0)
  return e.capacity ?? null
}

/** Progress foizi (0-100); sig'im cheklanmagan bo'lsa null */
export function fillPercent(e: Pick<AdmissionEvent, 'capacity' | 'slots' | 'registeredCount'>) {
  const cap = totalCapacity(e)
  if (!cap) return null
  return Math.min(100, Math.round((e.registeredCount / cap) * 100))
}

export const slotFull = (s: EventSlot) => s.registeredCount >= s.capacity

export const EVENT_TONE: Record<EventType, 'primary' | 'info' | 'warning' | 'success'> = {
  open_day: 'primary',
  test_day: 'info',
  trial_lesson: 'warning',
  interview_day: 'success',
}

export const REG_TONE: Record<RegStatus, 'neutral' | 'success' | 'danger' | 'info'> = {
  registered: 'info',
  attended: 'success',
  no_show: 'danger',
  cancelled: 'neutral',
}
