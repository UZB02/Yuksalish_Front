import type { TeacherWeek } from '@/api/timetable.api'
import { addDaysIso } from '@/utils/timetable'

/** Backend chegaralari bilan bir xil (homework.service.ts / homework.storage.ts) */
export const HOMEWORK_TEXT_MAX = 2000
export const HOMEWORK_MAX_FILES = 3
export const HOMEWORK_MAX_BYTES = 5 * 1024 * 1024
export const HOMEWORK_ACCEPT = 'image/jpeg,image/png,image/webp,application/pdf'
export const LESSON_BACK_DAYS = 7
export const DUE_MAX_DAYS = 30

const TYPES = new Set(HOMEWORK_ACCEPT.split(','))
const EXT = /\.(jpe?g|png|webp|pdf)$/i

export type HomeworkFileProblem = 'type' | 'size'

/** Klientdagi oldindan tekshiruv (asl tekshiruv serverda, magic-byte bilan) */
export function validateHomeworkFile(file: {
  name: string
  type: string
  size: number
}): HomeworkFileProblem | null {
  if (!(file.type ? TYPES.has(file.type) : EXT.test(file.name))) return 'type'
  return file.size > HOMEWORK_MAX_BYTES ? 'size' : null
}

export const fileSize = (n: number) =>
  n >= 1024 * 1024
    ? `${(n / 1024 / 1024).toFixed(1)} MB`
    : `${Math.max(1, Math.round(n / 1024))} KB`

/** "Ertaga": dars o'tib ketgan bo'lsa ham bugundan keyingi kun */
export const tomorrowFor = (lessonDate: string, today: string) =>
  addDaysIso(lessonDate > today ? lessonDate : today, 1)

export const dueLimit = (lessonDate: string) => addDaysIso(lessonDate, DUE_MAX_DAYS)

/** Jadvaldagi shu sinf+fanning `after` dan keyingi birinchi (bekor qilinmagan) darsi */
export function nextLessonDate(
  weeks: TeacherWeek[],
  classId: string,
  subjectId: string,
  after: string,
): string | null {
  const dates = weeks
    .flatMap((w) => w.days.flatMap((d) => d.lessons))
    .filter(
      (l) => !l.cancelled && l.classId === classId && l.subjectId === subjectId && l.date > after,
    )
    .map((l) => l.date)
    .sort()
  return dates[0] ?? null
}
