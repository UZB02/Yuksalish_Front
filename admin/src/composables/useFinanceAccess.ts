import { computed } from 'vue'
import { useNeedsSchool } from '@/composables/useNeedsSchool'
import { usePermission } from '@/composables/usePermission'
import { useFinanceSettingsStore } from '@/stores/financeSettings'
import { todayTashkent } from '@/utils/scoring'

/** Storno qilinadigan yozuvning kerakli maydonlari (kunlik ro'yxat ham, jurnal qatori ham mos) */
export interface ReversibleEntry {
  type: string
  /** Modul yoki ishorali: faqat |summa| ishlatiladi */
  amount: number
  createdBy: string | null
  reversed: boolean
  /** Yozuv kuni YYYY-MM-DD (Asia/Tashkent) */
  day: string | null
}

/**
 * Moliya ekranlari uchun ruxsat/holat bayroqlari. Yozish tugmalari:
 *  - superadmin maktab tanlamagan bo'lsa yoki maktabda moliya o'chiq bo'lsa o'chiq;
 *  - aks holda ruxsatga qarab (cash / approve / view).
 * Backend 403 ni baribir tekshiradi: bu yerda faqat ortiqcha tugmalar yashiriladi.
 */
export function useFinanceAccess() {
  const { can, user, isSuperadmin } = usePermission()
  const needsSchool = useNeedsSchool()
  const settings = useFinanceSettingsStore()

  const financeOff = computed(() => !needsSchool.value && settings.loaded && !settings.enabled)
  /** Yozuv (POST) tugmalari bloklangan */
  const writeBlocked = computed(() => needsSchool.value || financeOff.value)

  const canView = computed(() => can('finance.view'))
  const canCash = computed(() => can('finance.cash'))
  const canApprove = computed(() => can('finance.approve'))
  const canReports = computed(() => can('finance.reports'))
  const canManageRaw = computed(() => can('finance.manage'))
  const superadmin = computed(() => isSuperadmin())

  const canSearch = computed(() => canCash.value || canView.value)
  const canDaily = computed(() => canCash.value || canReports.value)
  /** Tarif/shartnoma/kelishuv yozish (finance.manage) */
  const canManage = computed(() => canManageRaw.value && !writeBlocked.value)
  /** Chegirma berish/bekor qilish: FAQAT superadmin */
  const canDiscount = computed(() => superadmin.value && !writeBlocked.value)
  /** Qayta hisobni ko'rish/tasdiqlash (finance.approve; superadmin ham) */
  const canRecalc = computed(() => canApprove.value && !writeBlocked.value)
  const canPay = computed(() => canCash.value && !writeBlocked.value)
  const canRefund = computed(() => canApprove.value && !writeBlocked.value)
  const canCloseDay = computed(
    () => (canCash.value || canApprove.value) && !writeBlocked.value && settings.cashDayClosing,
  )
  const canReverseAny = computed(() => (canCash.value || canApprove.value) && !writeBlocked.value)

  /**
   * Storno tugmasi ko'rinadimi: approve — har doim; aks holda cash + o'z yozuvi + bugun + summa <=
   * twoPersonThreshold + faqat to'lov. Bilinmagan holat (masalan, to'lovdan keyin qaytarish bor)
   * backendga qoldiriladi: tugma ko'rinadi, 403 sababi aynan ko'rsatiladi.
   */
  function canReverse(e: ReversibleEntry): boolean {
    if (!canReverseAny.value || e.reversed) return false
    if (e.type !== 'payment' && e.type !== 'refund') return false
    if (canApprove.value) return true
    if (!canCash.value || e.type !== 'payment') return false
    if (!user.value || e.createdBy !== user.value.id) return false
    if (e.day !== todayTashkent()) return false
    return Math.abs(e.amount) <= settings.twoPersonThreshold
  }

  return {
    needsSchool,
    financeOff,
    writeBlocked,
    canView,
    canCash,
    canApprove,
    canReports,
    canManageRaw,
    canManage,
    canDiscount,
    canRecalc,
    isSuperadmin: superadmin,
    canSearch,
    canDaily,
    canPay,
    canRefund,
    canCloseDay,
    canReverseAny,
    canReverse,
    userId: computed(() => user.value?.id ?? null),
  }
}
