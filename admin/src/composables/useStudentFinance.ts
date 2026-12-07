import { ref, type Ref } from 'vue'
import {
  financeApi,
  type FinanceBalance,
  type FinanceContract,
  type FinanceDiscount,
  type LedgerRow,
  type StudentMonths,
} from '@/api/finance.api'
import { studentsApi } from '@/api/students.api'
import type { ApiMeta, Student } from '@/api/types'

export const LEDGER_PAGE_SIZE = 20

/**
 * O'quvchi moliya kartasi ma'lumotlari: qoldiq, oylar, shartnoma, chegirmalar va sahifalangan jurnal.
 * `student` (ism/sinf) alohida va ixtiyoriy: o'quvchilar ruxsati bo'lmasa karta baribir ishlaydi.
 * O'quvchi almashsa eskirgan javoblar tashlanadi.
 */
export function useStudentFinance(studentId: Ref<string>) {
  const student = ref<Student | null>(null)
  const balance = ref<FinanceBalance | null>(null)
  const months = ref<StudentMonths | null>(null)
  const contracts = ref<FinanceContract[]>([])
  const discounts = ref<FinanceDiscount[]>([])
  const ledger = ref<LedgerRow[]>([])
  const ledgerMeta = ref<ApiMeta | null>(null)
  const ledgerPage = ref(1)
  const loading = ref(false)
  const ledgerLoading = ref(false)
  /** Asosiy yuklash xatosi (xom) */
  const error = ref<unknown>(null)
  const ledgerError = ref<unknown>(null)
  let seq = 0

  async function loadLedger(page = ledgerPage.value) {
    const my = seq
    const id = studentId.value
    ledgerLoading.value = true
    ledgerError.value = null
    try {
      const res = await financeApi.ledger(id, { page, limit: LEDGER_PAGE_SIZE })
      if (my !== seq) return
      ledger.value = res.items
      ledgerMeta.value = res.meta
      ledgerPage.value = page
    } catch (e) {
      if (my === seq) ledgerError.value = e
    } finally {
      if (my === seq) ledgerLoading.value = false
    }
  }

  async function load() {
    const my = ++seq
    const id = studentId.value
    loading.value = true
    error.value = null
    // Ism/sinf: ixtiyoriy (students.view bo'lmasa xato — e'tiborsiz)
    studentsApi
      .get(id)
      .then((s) => {
        if (my === seq) student.value = s
      })
      .catch(() => {
        if (my === seq) student.value = null
      })
    try {
      const [b, m, c, d] = await Promise.all([
        financeApi.balance(id),
        financeApi.months(id),
        financeApi.contracts({ studentId: id }),
        financeApi.discounts({ studentId: id }),
      ])
      if (my !== seq) return
      balance.value = b
      months.value = m
      contracts.value = c.items
      discounts.value = d.items
    } catch (e) {
      if (my === seq) error.value = e
    } finally {
      if (my === seq) loading.value = false
    }
    await loadLedger(1)
  }

  /** Yangi o'quvchiga o'tishda eski ma'lumot ko'rinmasin */
  function clear() {
    seq++
    student.value = null
    balance.value = null
    months.value = null
    contracts.value = []
    discounts.value = []
    ledger.value = []
    ledgerMeta.value = null
    ledgerPage.value = 1
    error.value = null
    ledgerError.value = null
  }

  return {
    student,
    balance,
    months,
    contracts,
    discounts,
    ledger,
    ledgerMeta,
    ledgerPage,
    loading,
    ledgerLoading,
    error,
    ledgerError,
    load,
    loadLedger,
    clear,
  }
}
