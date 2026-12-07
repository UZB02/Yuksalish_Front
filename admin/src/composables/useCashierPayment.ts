import { computed, ref, watch } from 'vue'
import {
  financeApi,
  type FinanceStudentHit,
  type LedgerMethod,
  type PayMethod,
} from '@/api/finance.api'
import { duplicateInfo, isRetryableError } from '@/utils/financeErrors'
import { MAX_PAYMENT_SOM, validateSom } from '@/utils/money'
import { useIdempotencyKey } from './useIdempotencyKey'

export interface ReceivedPayment {
  entryId: string
  receiptNo: string | null
  amount: number
  studentId: string
  studentName: string
  className: string
  method: LedgerMethod | null
  /** To'lovdan keyingi qoldiq: musbat = qarz, manfiy = avans */
  balance: number
}

export interface DuplicateWarning {
  receiptNo: string
  createdAt: string
}

/**
 * Kassa: to'lov qabul qilish oqimi. Muhim qoidalar (pul):
 *  - forma uchun bitta idempotentlik kaliti: faqat muvaffaqiyatdan keyin yoki o'quvchi/summa/usul
 *    o'zgarganda yangilanadi; tarmoq xatosi/5xx dan keyin qayta yuborish SHU kalit bilan;
 *  - 409 PROBABLE_DUPLICATE: ogohlantirish; "Baribir qabul qilish" = shu kalit + confirmDuplicate;
 *  - yuborilayotganda ikkinchi chaqiruv e'tiborsiz (bitta so'rov).
 */
export function useCashierPayment(opts: { onPaid?: (r: ReceivedPayment) => void } = {}) {
  const student = ref<FinanceStudentHit | null>(null)
  const amount = ref<number | null>(null)
  const method = ref<PayMethod>('cash')
  const note = ref('')
  const submitting = ref(false)
  /** Oxirgi xato (xom): ko'rinish tarjimani o'zi qiladi */
  const error = ref<unknown>(null)
  const duplicate = ref<DuplicateWarning | null>(null)
  const received = ref<ReceivedPayment | null>(null)

  const { key, rotate } = useIdempotencyKey(
    () => `${student.value?.studentId ?? ''}|${amount.value ?? ''}|${method.value}`,
  )

  // Asosiy maydon o'zgarsa eski ogohlantirish/xato ma'nosiz
  watch([student, amount, method], () => {
    duplicate.value = null
    error.value = null
  })

  const hasContract = computed(() => !!student.value?.activeContract)
  const amountError = computed(() =>
    amount.value === null ? null : validateSom(amount.value, MAX_PAYMENT_SOM),
  )
  const valid = computed(
    () =>
      !!student.value && hasContract.value && amount.value !== null && amountError.value === null,
  )
  /** Yuborish mumkin (yuborilayotgan bo'lmasa) */
  const canSubmit = computed(() => valid.value && !submitting.value)
  /** To'lovdan keyingi qoldiq (ko'rsatma) */
  const balanceAfter = computed(() =>
    valid.value && student.value ? student.value.balance - (amount.value as number) : null,
  )
  const retryable = computed(() => error.value !== null && isRetryableError(error.value))

  function selectStudent(hit: FinanceStudentHit | null) {
    if (hit && !hit.activeContract) return // shartnomasiz tanlanmaydi
    // Boshqa o'quvchi: oldingi summa/izoh unga tasodifan o'tib ketmasin
    if (hit?.studentId !== student.value?.studentId) {
      amount.value = null
      note.value = ''
    }
    student.value = hit
    if (hit) received.value = null
  }

  async function submit(confirmDuplicate = false): Promise<boolean> {
    if (submitting.value) return false // ikki marta bosish: bitta so'rov
    if (!valid.value || !student.value || amount.value === null) return false
    submitting.value = true
    error.value = null
    const st = student.value
    const sum = amount.value
    const body = {
      studentId: st.studentId,
      amount: sum,
      method: method.value,
      idempotencyKey: key.value,
      ...(note.value.trim() ? { note: note.value.trim() } : {}),
      ...(confirmDuplicate ? { confirmDuplicate: true } : {}),
    }
    try {
      const res = await financeApi.createPayment(body)
      const done: ReceivedPayment = {
        entryId: res.id,
        receiptNo: res.receiptNo,
        amount: Math.abs(res.amount),
        studentId: st.studentId,
        studentName: st.fullName,
        className: st.className,
        method: res.method,
        balance: res.balance,
      }
      duplicate.value = null
      received.value = done
      // Muvaffaqiyat: yangi to'lov = yangi kalit; forma keyingi o'quvchi uchun tozalanadi
      student.value = null
      amount.value = null
      note.value = ''
      error.value = null
      rotate()
      opts.onPaid?.(done)
      return true
    } catch (e) {
      const dup = duplicateInfo(e)
      if (dup) {
        duplicate.value = { receiptNo: dup.receiptNo, createdAt: dup.createdAt }
        error.value = null
      } else {
        // Kalit O'ZGARMAYDI: qayta yuborish (tarmoq/5xx) shu kalit bilan
        error.value = e
      }
      return false
    } finally {
      submitting.value = false
    }
  }

  function dismissDuplicate() {
    duplicate.value = null
  }
  function dismissReceived() {
    received.value = null
  }
  function reset() {
    student.value = null
    amount.value = null
    note.value = ''
    duplicate.value = null
    error.value = null
  }

  return {
    student,
    amount,
    method,
    note,
    submitting,
    error,
    duplicate,
    received,
    key,
    hasContract,
    amountError,
    valid,
    canSubmit,
    balanceAfter,
    retryable,
    selectStudent,
    submit,
    dismissDuplicate,
    dismissReceived,
    reset,
  }
}
