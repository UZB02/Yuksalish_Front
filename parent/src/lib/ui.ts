import type { DayStatus } from './types'

/** Baho rangi (Tailwind sinf nomlari): 5 va 4 och-yashil (brand-soft), 3 sariq, 2 qizil */
export function gradeClass(v: number | null | undefined): string {
  if (v == null) return 'bg-muted text-fg-soft'
  const r = Math.round(v)
  if (r >= 4) return 'bg-brand-soft text-brand'
  if (r === 3) return 'bg-warn/15 text-warn'
  return 'bg-bad/15 text-bad'
}

/** O'rtacha: bitta kasr, vergul bilan (o'zbek/rus) */
export function fmtAvg(n: number | null | undefined): string {
  return n == null ? '—' : n.toFixed(1).replace('.', ',')
}
export function fmtPercent(n: number | null | undefined): string {
  return n == null ? '—' : `${Math.round(n * 10) / 10}%`.replace('.', ',')
}

export function statusClass(s: DayStatus | null | undefined): string {
  switch (s) {
    case 'present':
      return 'bg-ok/15 text-ok'
    case 'late':
      return 'bg-warn/15 text-warn'
    case 'absent_excused':
      return 'bg-brand-soft text-brand'
    case 'absent_unexcused':
      return 'bg-bad/15 text-bad'
    case 'partial':
      return 'bg-warn/15 text-warn'
    default:
      return 'bg-muted text-fg-soft'
  }
}
export const statusKey = (s: DayStatus | null | undefined) => `att.status.${s ?? 'none'}`

/** Davr kaliti -> i18n (chorak/oy/yil) */
export function periodLabel(
  key: string,
  t: (k: string, n?: Record<string, unknown>) => string,
): string {
  if (key === 'year') return t('period.year')
  if (/^p\d$/.test(key)) return t('period.quarter', { n: key.slice(1) })
  if (key.startsWith('month:')) {
    const m = Number(key.slice(12, 14))
    return t(`monthsNom.${m - 1}`)
  }
  return key
}

export function fmtDuration(sec: number | null | undefined): string {
  if (sec == null) return '—'
  const m = Math.floor(sec / 60)
  return `${m}:${String(sec % 60).padStart(2, '0')}`
}

export function gradeBar(v: number): string {
  if (v >= 5) return 'bg-ok'
  if (v === 4) return 'bg-brand'
  if (v === 3) return 'bg-warn'
  return 'bg-bad'
}

/** Imtihon holati yorlig'i (O'tdi / O'tmadi / Tekshirilmoqda / E'lon qilinmagan) */
export function examPill(e: {
  resultStatus: 'available' | 'unpublished' | 'pending'
  passed?: boolean | null
}): { key: string; cls: string } | null {
  if (e.resultStatus === 'pending')
    return { key: 'exams.status.pending', cls: 'bg-warn/15 text-warn' }
  if (e.resultStatus === 'unpublished')
    return { key: 'exams.status.unpublished', cls: 'bg-muted text-fg-soft' }
  if (e.passed === true) return { key: 'exams.passed', cls: 'bg-brand-soft text-brand' }
  if (e.passed === false) return { key: 'exams.failed', cls: 'bg-bad/15 text-bad' }
  return null
}
