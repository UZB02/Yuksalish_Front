import { computed, ref } from 'vue'
import { todayTashkent } from '@/utils/scoring'
import { periodRange, validRange, type PeriodKey } from '@/utils/teacherActivity'

/**
 * Faollik sahifalari uchun davr holati. Tayyor davrlar (shu hafta, o'tgan hafta, oy) sanalarni o'zi
 * hisoblaydi; "Oraliq" da foydalanuvchi sanalarni kiritadi. `onChange` faqat yaroqli davrda chaqiriladi.
 */
export function useActivityPeriod(initial: PeriodKey, onChange: () => void) {
  const today = todayTashkent()
  const period = ref<PeriodKey>(initial)
  const init = periodRange(initial, today) ?? periodRange('lastWeek', today)!
  const from = ref(init.from)
  const to = ref(init.to)
  const range = computed(() => ({ from: from.value, to: to.value }))
  const valid = computed(() => validRange(range.value))

  function setPeriod(k: PeriodKey) {
    period.value = k
    const r = periodRange(k, today)
    if (r) {
      from.value = r.from
      to.value = r.to
    }
    if (valid.value) onChange()
  }
  function setFrom(v: string) {
    from.value = v
    if (valid.value) onChange()
  }
  function setTo(v: string) {
    to.value = v
    if (valid.value) onChange()
  }
  return { today, period, from, to, range, valid, setPeriod, setFrom, setTo }
}
