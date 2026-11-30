import { computed, ref } from 'vue'
import { isApiError, toApiError } from '@/api/errors'
import { gradesApi } from '@/api/grades.api'
import type {
  BulkGradeItem,
  BulkScoresResult,
  GradeSheetLesson,
  GradeSheetStudent,
} from '@/api/types'
import {
  gradeDraftsEqual,
  validateGradeDraft,
  type GradeDraft,
  type GradeDraftErrors,
} from '@/utils/grades'
import { gradeAbsence, loadAbsenceMap, type AbsenceCategory } from '@/utils/absence'
import { bulkItemErrors, type BulkItemError } from '@/utils/errors'
import { todayTashkent } from '@/utils/scoring'
import { useBulkRows, type BulkRow } from './useBulkRows'

export type GradeRowStatus = 'empty' | 'saved' | 'dirty' | 'error' | 'locked'

export interface GradeSheetRow extends BulkRow<GradeDraft> {
  studentId: string
  fullName: string
  photo?: string | null
  studentCode: string | null
  /** Serverdagi shu fan/kun bahosi (kim qo'ygan bo'lsa ham) */
  gradeId: string | null
  /** Baho qo'ygan o'qituvchi (ma'lumot uchun) */
  gradedBy: string | null
  /** O'quvchi shu dars/kunda yo'q (davomat): yangi baho qo'yib bo'lmaydi, mavjudini o'chirish mumkin */
  absent: AbsenceCategory | null
}

const emptyDraft = (): GradeDraft => ({ value: null, comment: '' })

/** Saqlash natijasi: bulk natijasi + o'chirilgan (bekor qilingan) baholar soni. */
export type GradeSaveResult = BulkScoresResult & { deleted: number }

const errorText = (e: unknown): string => toApiError(e).message

/** Serverda bahosi bor, lekin qoralamada baho olib tashlangan — saqlashda o'chiriladi. */
export const isPendingDelete = (r: Pick<GradeSheetRow, 'gradeId' | 'draft'>): boolean =>
  r.gradeId !== null && r.draft.value === null

export function toGradeRow(s: GradeSheetStudent): GradeSheetRow {
  const d: GradeDraft = s.grade
    ? { value: s.grade.value, comment: s.grade.comment ?? '' }
    : emptyDraft()
  return {
    studentId: s.studentId,
    fullName: s.fullName,
    studentCode: s.studentCode,
    photo: s.photo ?? null,
    gradeId: s.grade?.id ?? null,
    gradedBy: s.grade?.teacher.fullName ?? null,
    absent: null,
    editable: s.grade ? s.grade.editable : true,
    baseline: { ...d },
    draft: { ...d },
    serverError: null,
  }
}

/**
 * Fan baholash varag'i holati (sinf + fan + sana): dirty tracking, validatsiya,
 * faqat o'zgargan qatorlarni bulk yuborish. Umumiy mexanika `useBulkRows` da.
 */
export function useGradeSheet(getClassId: () => string, getSubjectId: () => string) {
  const date = ref(todayTashkent())
  const className = ref('')
  const subjectName = ref('')
  const backdateDays = ref(3)
  const editWindowHours = ref(24)
  const loading = ref(false)
  const loadError = ref<unknown>(null)
  const saving = ref(false)
  /** Foydalanuvchi (yoki havola) tanlagan dars; null - serverga qoldiriladi */
  const requestedLesson = ref<number | null>(null)
  /** Server aniqlagan dars: null - tanlanishi kerak; 0 - darsga bog'lanmagan */
  const lessonNo = ref<number | null>(0)
  const lessons = ref<GradeSheetLesson[]>([])
  const hasTimetable = ref(false)
  /** Ommaviy saqlashda server rad etgan o'quvchilar (yo'q o'quvchi va h.k.) */
  const bulkErrors = ref<BulkItemError[]>([])
  let requestId = 0

  const core = useBulkRows<GradeDraft, GradeSheetRow>({
    keyOf: (r) => r.studentId,
    hasRecord: (r) => r.gradeId !== null,
    equal: gradeDraftsEqual,
    // Baholanmagan va hech narsa kiritilmagan qator o'zgarish emas.
    isBlank: (d) => d.value === null && d.comment.trim() === '',
    // Saqlangan bahoni bo'shatish — o'chirish: "bahoni tanlang" xatosi emas.
    validate: (r) => (isPendingDelete(r) ? {} : validateGradeDraft(r.draft)),
  })
  const { rows, isDirty, invalidDirty, changedCount } = core

  async function load(opts: { keepDirty?: boolean } = {}) {
    const classId = getClassId()
    const subjectId = getSubjectId()
    if (!classId || !subjectId) {
      core.replaceRows([], false)
      return
    }
    const current = ++requestId
    loading.value = true
    loadError.value = null
    try {
      const [sheet, absence] = await Promise.all([
        gradesApi.sheet(classId, subjectId, date.value, requestedLesson.value),
        loadAbsenceMap(classId, date.value),
      ])
      if (current !== requestId) return
      className.value = sheet.class.name
      subjectName.value = sheet.subject.name
      backdateDays.value = sheet.settings.backdateDays
      editWindowHours.value = sheet.settings.editWindowHours
      lessonNo.value = sheet.lessonNo
      lessons.value = sheet.lessons ?? []
      hasTimetable.value = !!sheet.hasTimetable
      const fresh = sheet.students.map(toGradeRow)
      for (const r of fresh) r.absent = gradeAbsence(absence.get(r.studentId), sheet.lessonNo ?? 0)
      core.replaceRows(fresh, !!opts.keepDirty)
    } catch (e) {
      if (current === requestId) loadError.value = e
    } finally {
      if (current === requestId) loading.value = false
    }
  }

  /** Yo'q o'quvchida faqat mavjud bahoni o'chirish (value: null) yoki o'chirishni bekor qilish mumkin. */
  function patch(key: string, change: Partial<GradeDraft>) {
    const row = rows.value.find((r) => r.studentId === key)
    if (row?.absent) {
      const clears = change.value === null
      const undoes = change.value !== undefined && change.value === row.baseline.value
      if (row.gradeId === null || (!clears && !undoes)) return
      change = { value: change.value }
    }
    bulkErrors.value = []
    core.patch(key, change)
  }
  function applyToSelected(change: Partial<GradeDraft>) {
    for (const r of rows.value) if (core.selected.has(r.studentId)) patch(r.studentId, change)
  }

  const errorsOf = (r: GradeSheetRow): GradeDraftErrors =>
    isPendingDelete(r) ? {} : validateGradeDraft(r.draft)

  function statusOf(r: GradeSheetRow): GradeRowStatus {
    if (!r.editable) return 'locked'
    if (r.serverError) return 'error'
    if (isDirty(r)) return Object.keys(errorsOf(r)).length ? 'error' : 'dirty'
    return r.gradeId ? 'saved' : 'empty'
  }

  /** Fanning kunda bir nechta darsi bor, lekin dars hali tanlanmagan */
  const needsLesson = computed(() => lessons.value.length > 1 && lessonNo.value === null)
  const canSave = computed(
    () =>
      changedCount.value > 0 &&
      invalidDirty.value.length === 0 &&
      !saving.value &&
      lessonNo.value !== null,
  )

  /** Dars tanlash: tanlov saqlanadi va varaq shu dars uchun qayta yuklanadi */
  async function pickLesson(n: number | null) {
    requestedLesson.value = n
    await load()
  }
  const hasUnsaved = computed(() => changedCount.value > 0)

  /** Faqat o'zgargan va to'g'ri qatorlar. */
  const buildItems = (): BulkGradeItem[] =>
    core
      .validDirty()
      .filter((r) => !isPendingDelete(r))
      .map((r) => ({
        studentId: r.studentId,
        value: r.draft.value as number,
        comment: r.draft.comment.trim() === '' ? null : r.draft.comment.trim(),
      }))

  const gradedCount = computed(() => rows.value.filter((r) => r.gradeId !== null).length)
  const total = computed(() => rows.value.length)

  async function save() {
    if (!canSave.value) return null
    const items = buildItems()
    const deletions = core.validDirty().filter(isPendingDelete)
    saving.value = true
    bulkErrors.value = []
    try {
      const result: GradeSaveResult = items.length
        ? await gradesApi
            .bulk({
              classId: getClassId(),
              subjectId: getSubjectId(),
              date: date.value,
              lessonNo: lessonNo.value as number,
              items,
            })
            .then((r) => ({ ...r, failed: [...r.failed], deleted: 0 }))
        : { created: 0, updated: 0, failed: [], deleted: 0 }
      // Bekor qilingan (qayta bosilgan) saqlangan baholar: har biri alohida o'chiriladi.
      const deleted = await Promise.allSettled(
        deletions.map((r) => gradesApi.remove(r.gradeId as string)),
      )
      let deletedOk = 0
      deleted.forEach((d, i) => {
        if (d.status === 'fulfilled') deletedOk++
        else {
          const row = deletions[i] as GradeSheetRow
          result.failed.push({
            studentId: row.studentId,
            code: 'DELETE_FAILED',
            message: errorText(d.reason),
          })
        }
      })
      result.deleted = deletedOk
      core.applyBulkResult(
        new Set([...items.map((i) => i.studentId), ...deletions.map((r) => r.studentId)]),
        result.failed,
      )
      // Server maydonlarini (id, editable) yangilaymiz; xatoli qoralamalar saqlanadi.
      await load({ keepDirty: true })
      return result
    } catch (e) {
      // Bitta yo'q o'quvchi bo'lsa butun so'rov 400: qaysi qatorlar ekanini belgilaymiz.
      if (isApiError(e)) {
        const list = bulkItemErrors(e)
        bulkErrors.value = list
        for (const it of list) {
          const row = rows.value.find((r) => r.studentId === it.studentId)
          if (row) row.serverError = it.message
        }
      }
      throw e
    } finally {
      saving.value = false
    }
  }

  return {
    date,
    className,
    subjectName,
    backdateDays,
    editWindowHours,
    requestedLesson,
    lessonNo,
    lessons,
    hasTimetable,
    needsLesson,
    pickLesson,
    rows,
    loading,
    loadError,
    saving,
    selected: core.selected,
    load,
    isDirty,
    errorsOf,
    statusOf,
    invalidDirty,
    changedCount,
    canSave,
    hasUnsaved,
    buildItems,
    gradedCount,
    total,
    bulkErrors,
    patch,
    applyToSelected,
    toggleSelect: core.toggleSelect,
    selectAll: core.selectAll,
    save,
    discard: core.discard,
  }
}

export type GradeSheetState = ReturnType<typeof useGradeSheet>
