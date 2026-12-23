import { toApiError } from '@/api/errors'
import type { Survey, SurveyStatus } from '@/api/types'
import { detailedErrorMessage } from '@/utils/errors'
import { formatDate } from '@/utils/format'

export const SURVEY_TITLE_MAX = 120
export const SURVEY_DESCRIPTION_MAX = 1000
export const SURVEY_QUESTION_MAX = 300
export const SURVEY_OPTION_MAX = 100
export const SURVEY_OPTIONS_MAX = 10
export const SURVEY_QUESTIONS_MAX = 20

export function surveyStatusTone(s: SurveyStatus): 'warning' | 'success' | 'neutral' {
  if (s === 'draft') return 'warning'
  return s === 'open' ? 'success' : 'neutral'
}

/** ISO vaqtni Toshkent kuni (yyyy-mm-dd) ga aylantiradi */
export function tashkentDay(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tashkent',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d)
}

export function surveyAudienceLabel(
  s: Survey,
  t: (key: string, p?: Record<string, unknown>) => string,
): string {
  if (s.audience.type === 'school') return t('parents.announcements.audienceType.school')
  if (s.audience.type === 'students') {
    return t('parents.announcements.audienceStudents', { n: s.audience.studentIds.length })
  }
  return s.audience.classes.map((c) => c.name ?? '-').join(', ')
}

/** "23.12.2026 - 30.12.2026" (nashr va muddat); bo'sh bo'lsa '' */
export function surveyPeriod(s: Survey): string {
  return [tashkentDay(s.publishedAt), tashkentDay(s.closesAt)]
    .filter(Boolean)
    .map((d) => formatDate(d))
    .join(' - ')
}

/** 3.8 -> "3,8" */
export const fmtDecimal = (v: number) => String(Math.round(v * 10) / 10).replace('.', ',')

/** 409/400 va 429 (kunlik limit) da serverning aniq xabari ko'rsatiladi */
export function surveyErrorMessage(err: unknown, t: (key: string) => string): string {
  const e = toApiError(err)
  if (e.code === 'RATE_LIMITED' && e.message && !/^Request failed/.test(e.message)) return e.message
  return detailedErrorMessage(e, t)
}
