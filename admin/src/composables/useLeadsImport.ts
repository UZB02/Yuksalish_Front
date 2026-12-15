import { computed, ref, type UnwrapNestedRefs } from 'vue'
import { isApiError } from '@/api/errors'
import { leadsApi } from '@/api/leads.api'
import type { LeadImportPreview, LeadImportResult, LeadImportStatus } from '@/api/leads.api'
import { i18n } from '@/i18n'
import { errorMessage } from '@/utils/errors'
import { validateImportFile } from '@/utils/importFile'

export type LeadsImportStep = 'upload' | 'preview' | 'result'
export type LeadsRowFilter = 'all' | LeadImportStatus

export function describeLeadsImportError(e: unknown): string {
  const t = i18n.global.t
  if (isApiError(e)) {
    if (e.status === 413) return t('import.errors.tooLarge')
    if (e.status === 404) return t('import.errors.expired')
    if (e.status === 409) return t('leadsImport.errors.alreadyDone')
    if (e.status === 429) return t('leadsImport.errors.rateLimited')
    if (e.code === 'VALIDATION_ERROR' && e.message) return e.message
  }
  return errorMessage(e, t)
}

export const LEAD_IMPORT_TONE: Record<LeadImportStatus, 'success' | 'info' | 'neutral' | 'danger'> =
  {
    new: 'success',
    duplicate: 'info',
    fileDuplicate: 'neutral',
    error: 'danger',
  }

/** Lidlar Excel import ustasi: upload -> preview -> result */
export function useLeadsImport() {
  const t = i18n.global.t
  const step = ref<LeadsImportStep>('upload')
  const file = ref<File | null>(null)
  const fileError = ref('')
  const uploading = ref(false)
  const progress = ref(0)
  const preview = ref<LeadImportPreview | null>(null)
  const filter = ref<LeadsRowFilter>('all')
  const skipDuplicates = ref(true)
  const confirming = ref(false)
  const result = ref<LeadImportResult | null>(null)
  const error = ref('')

  const filteredRows = computed(() => {
    const rows = preview.value?.rows ?? []
    return filter.value === 'all' ? rows : rows.filter((r) => r.status === filter.value)
  })
  /** Yaratiladigan qatorlar: yangi + (o'tkazib yuborilmasa) takrorlar */
  const importableCount = computed(() => {
    const c = preview.value?.counts
    if (!c) return 0
    return c.new + (skipDuplicates.value ? 0 : c.duplicate + c.fileDuplicate)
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
      preview.value = await leadsApi.importPreview(file.value, (p) => (progress.value = p))
      filter.value = 'all'
      skipDuplicates.value = true
      step.value = 'preview'
    } catch (e) {
      error.value = describeLeadsImportError(e)
    } finally {
      uploading.value = false
    }
  }

  async function confirm() {
    if (!preview.value || !canConfirm.value) return
    confirming.value = true
    error.value = ''
    try {
      result.value = await leadsApi.importCommit(preview.value.sessionId, skipDuplicates.value)
      step.value = 'result'
    } catch (e) {
      error.value = describeLeadsImportError(e)
      // 404 (muddati o'tgan) va 409 (ishlatilgan): sessiya yaroqsiz, qayta yuklash kerak
      if (isApiError(e) && (e.status === 404 || e.status === 409)) {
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
      error.value = describeLeadsImportError(e)
    }
  }
  const downloadTemplate = () => runDownload(() => leadsApi.importTemplate())
  const downloadErrors = () => {
    const id = preview.value?.sessionId
    return id ? runDownload(() => leadsApi.importErrors(id)) : Promise.resolve()
  }

  const setFilter = (f: LeadsRowFilter) => (filter.value = f)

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
    skipDuplicates.value = true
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
    skipDuplicates,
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

export type LeadsImportWizard = UnwrapNestedRefs<ReturnType<typeof useLeadsImport>>
