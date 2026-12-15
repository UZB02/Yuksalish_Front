import { computed, onMounted, ref, watch, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { academicYearsApi } from '@/api/academicYears.api'
import { leadReportsApi, type LeadReport, type ReportParams } from '@/api/leadReports.api'
import type { LeadSource } from '@/api/leads.api'
import type { AcademicYear } from '@/api/types'
import { useToast } from '@/composables/useToast'
import { detailedErrorMessage } from '@/utils/errors'
import { resolvePeriod, type ReportPeriodKey } from '@/utils/leadReport'

/** Qabul hisoboti sahifasi holati: filtrlar -> so'rov parametrlari, yuklash, Excel. */
/** `enabled=false` (masalan maktab tanlanmagan) bo'lsa so'rov yuborilmaydi. */
export function useLeadReport(enabled: Readonly<Ref<boolean>>) {
  const { t } = useI18n()
  const toast = useToast()

  const yearId = ref('')
  const periodKey = ref<ReportPeriodKey>('90')
  const customFrom = ref('')
  const customTo = ref('')
  const ownerId = ref('')
  const source = ref<'' | LeadSource>('')

  const years = ref<AcademicYear[]>([])
  const data = ref<LeadReport | null>(null)
  const loading = ref(false)
  const error = ref('')
  const exporting = ref(false)
  /** Mas'ul filtri variantlari: hisobotda ko'rilgan xodimlar (filtr o'zi ro'yxatni toraytirmasin) */
  const owners = ref(new Map<string, string>())
  let seq = 0

  const yearForPeriod = computed(
    () =>
      years.value.find((y) => y.id === yearId.value) ?? years.value.find((y) => y.isActive) ?? null,
  )
  const period = computed(() =>
    resolvePeriod({
      key: periodKey.value,
      customFrom: customFrom.value,
      customTo: customTo.value,
      year: yearForPeriod.value,
    }),
  )
  const periodError = computed(() => (period.value.ok ? null : period.value.error))

  const params = computed<ReportParams | null>(() => {
    const p = period.value
    if (!p.ok) return null
    return {
      from: p.from,
      to: p.to,
      academicYearId: yearId.value || undefined,
      ownerId: ownerId.value || undefined,
      source: source.value || undefined,
    }
  })

  async function load() {
    const q = enabled.value ? params.value : null
    if (!q) {
      data.value = null
      return
    }
    const cur = ++seq
    loading.value = true
    error.value = ''
    try {
      const res = await leadReportsApi.summary(q)
      if (cur !== seq) return
      data.value = res
      for (const s of res.staff) {
        if (s.ownerId && s.fullName) owners.value.set(s.ownerId, s.fullName)
      }
    } catch (e) {
      if (cur !== seq) return
      error.value = detailedErrorMessage(e, t)
      data.value = null
    } finally {
      if (cur === seq) loading.value = false
    }
  }

  async function exportXlsx() {
    const q = params.value
    if (!q || exporting.value) return
    exporting.value = true
    try {
      await leadReportsApi.exportXlsx(q)
    } catch (e) {
      toast.error(detailedErrorMessage(e, t))
    } finally {
      exporting.value = false
    }
  }

  onMounted(async () => {
    // O'quv yillari ro'yxati ixtiyoriy: yuklanmasa ham hisobot ishlaydi (faol yil bo'yicha)
    try {
      years.value = (await academicYearsApi.list()).items
    } catch {
      years.value = []
    }
  })

  // Filtrlar o'zgarsa qayta yuklanadi (qiymat bir xil bo'lsa — yo'q)
  watch(
    () => JSON.stringify(params.value),
    () => void load(),
    { immediate: true },
  )

  return {
    yearId,
    periodKey,
    customFrom,
    customTo,
    ownerId,
    source,
    years,
    data,
    loading,
    error,
    exporting,
    owners,
    period,
    periodError,
    load,
    exportXlsx,
  }
}
