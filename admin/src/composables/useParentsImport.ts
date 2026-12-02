import { computed, ref, type UnwrapNestedRefs } from 'vue'
import { isApiError } from '@/api/errors'
import { parentsApi } from '@/api/parents.api'
import type { ParentImportPreview, ParentImportResult, ParentImportStatus } from '@/api/types'
import { i18n } from '@/i18n'
import { errorMessage } from '@/utils/errors'
import { validateImportFile } from '@/utils/importFile'

export type ParentsImportStep = 'upload' | 'preview' | 'result'
export type ParentsRowFilter = 'all' | 'error' | 'warning'

export function describeParentsImportError(e: unknown): string {
  const t = i18n.global.t
  if (isApiError(e)) {
    if (e.status === 413) return t('import.errors.tooLarge')
    if (e.status === 404) return t('import.errors.expired')
    if (e.status === 409) return t('import.errors.alreadyDone')
    if (e.code === 'VALIDATION_ERROR' && e.message) return e.message
  }
  return errorMessage(e, t)
}

export const PARENT_IMPORT_TONE: Record<
  ParentImportStatus,
  'success' | 'info' | 'neutral' | 'danger'
> = {
  create: 'success',
  link: 'info',
  exists: 'neutral',
  error: 'danger',
}

/** Ota-onalar Excel import ustasi: upload -> preview -> result. */
export function useParentsImport() {
  const t = i18n.global.t
  const step = ref<ParentsImportStep>('upload')
  const file = ref<File | null>(null)
  const fileError = ref('')
  const uploading = ref(false)
  const progress = ref(0)
  const preview = ref<ParentImportPreview | null>(null)
  const filter = ref<ParentsRowFilter>('all')
  const confirming = ref(false)
  const result = ref<ParentImportResult | null>(null)
  const error = ref('')

  const filteredRows = computed(() => {
    const rows = preview.value?.rows ?? []
    if (filter.value === 'error') return rows.filter((r) => r.status === 'error')
    if (filter.value === 'warning') return rows.filter((r) => r.warnings.length > 0)
    return rows
  })
  const importableCount = computed(() => {
    const s = preview.value?.summary
    return s ? s.create + s.link : 0
  })
  const canConfirm = computed(() => importableCount.value > 0 && !confirming.value)

  function selectFile(f: File | null) {
    error.value = ''
    if (!f) {
      file.value = null
      fileError.value = ''
      return
    }
    const key = validateImportFile(f)
    fileError.value = key ? t(key) : ''
    file.value = key ? null : f
  }

  async function upload() {
    if (!file.value || uploading.value) return
    uploading.value = true
    progress.value = 0
    error.value = ''
    try {
      preview.value = await parentsApi.importPreview(file.value, (p) => (progress.value = p))
      filter.value = 'all'
      step.value = 'preview'
    } catch (e) {
      error.value = describeParentsImportError(e)
    } finally {
      uploading.value = false
    }
  }

  async function confirm() {
    if (!preview.value || !canConfirm.value) return
    confirming.value = true
    error.value = ''
    try {
      result.value = await parentsApi.importConfirm(preview.value.importId)
      step.value = 'result'
    } catch (e) {
      error.value = describeParentsImportError(e)
      // 404: sessiya yo'q yoki muddati o'tgan - qayta yuklash kerak
      if (isApiError(e) && e.status === 404) {
        step.value = 'upload'
        preview.value = null
      }
    } finally {
      confirming.value = false
    }
  }

  async function runDownload(action: () => Promise<unknown>) {
    error.value = ''
    try {
      await action()
    } catch (e) {
      error.value = describeParentsImportError(e)
    }
  }
  const downloadTemplate = () => runDownload(() => parentsApi.importTemplate())
  const downloadErrors = () => {
    const id = preview.value?.importId
    return id ? runDownload(() => parentsApi.importErrors(id)) : Promise.resolve()
  }

  const setFilter = (f: ParentsRowFilter) => (filter.value = f)

  function backToUpload() {
    step.value = 'upload'
    preview.value = null
    error.value = ''
  }

  function reset() {
    step.value = 'upload'
    file.value = null
    fileError.value = ''
    uploading.value = false
    progress.value = 0
    preview.value = null
    filter.value = 'all'
    confirming.value = false
    result.value = null
    error.value = ''
  }

  return {
    step,
    file,
    fileError,
    uploading,
    progress,
    preview,
    filter,
    confirming,
    result,
    error,
    filteredRows,
    importableCount,
    canConfirm,
    selectFile,
    upload,
    confirm,
    downloadTemplate,
    downloadErrors,
    setFilter,
    backToUpload,
    reset,
  }
}

export type ParentsImportWizard = UnwrapNestedRefs<ReturnType<typeof useParentsImport>>
