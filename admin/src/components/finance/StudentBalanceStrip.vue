<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { FinanceContract, StudentMonths } from '@/api/finance.api'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import { formatDayMonth } from '@/utils/format'
import { formatSom } from '@/utils/money'
import BalanceText from './BalanceText.vue'

/** Ko'rsatkichlar qatori (bitta karta, 4 bo'lak): Qoldiq, Oylik summa, Keyingi muddat, Yil bo'yi to'langan. */
const props = defineProps<{
  balance: number
  months: StudentMonths | null
  contract: FinanceContract | null
  /** Joriy oyda faol chegirma foizi (0 = chegirmasiz) */
  discountPercent: number
  /** Shartnomada "qayta hisob kutilmoqda" belgisi bor */
  recalcPending?: boolean
  /** finance.approve: "Ko'rib chiqish" tugmasi */
  canReview?: boolean
}>()
const emit = defineEmits<{ review: [] }>()
const { t } = useI18n()

const overdue = computed(
  () =>
    props.months?.months.filter((m) => m.status === 'debt' || m.status === 'partial').length ?? 0,
)
/** Keyingi (hali o'tmagan) muddat: kechikkan qarzlar "N oy kechikkan" badge'ida ko'rinadi */
const next = computed(() => {
  const d = new Date()
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const m = props.months?.months.find((x) => x.dueDate >= today && x.due - x.paid > 0)
  return m ? { date: m.dueDate, left: m.due - m.paid } : null
})
const yearDue = computed(
  () =>
    (props.months?.months.reduce((s, m) => s + Math.max(m.due, 0), 0) ?? 0) +
    (props.months?.opening?.due ?? 0),
)
const yearPaid = computed(
  () =>
    (props.months?.months.reduce((s, m) => s + m.paid, 0) ?? 0) +
    (props.months?.opening?.paid ?? 0),
)
const percent = computed(() =>
  yearDue.value > 0 ? Math.min(100, Math.round((yearPaid.value / yearDue.value) * 100)) : 0,
)
</script>

<template>
  <div
    class="grid divide-y divide-border rounded-xl border border-border bg-surface shadow-card sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x"
    data-testid="balance-strip"
  >
    <div class="p-4">
      <p class="text-xs font-medium text-fg-muted">{{ t('finance.student.kpiBalance') }}</p>
      <p class="mt-1 text-2xl font-semibold" data-testid="kpi-balance">
        <BalanceText :balance="balance" with-unit />
      </p>
      <p class="mt-1.5 min-h-5">
        <BaseBadge v-if="overdue > 0" tone="danger">
          {{ t('finance.student.overdueMonths', { n: overdue }) }}
        </BaseBadge>
      </p>
    </div>
    <div class="p-4">
      <p class="text-xs font-medium text-fg-muted">{{ t('finance.student.kpiMonthly') }}</p>
      <p class="mt-1 text-2xl font-semibold tabular-nums text-fg">
        {{ contract ? formatSom(contract.monthlyAmount) : '—' }}
      </p>
      <p class="mt-1.5 flex min-h-5 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-fg-muted">
        <span>
          {{
            discountPercent > 0
              ? t('finance.student.discountLine', { p: discountPercent })
              : t('finance.student.noDiscount')
          }}
        </span>
        <BaseBadge v-if="recalcPending" tone="warning" data-testid="strip-recalc-pending">
          {{ t('finance.recalc.pendingBadge') }}
        </BaseBadge>
        <button
          v-if="recalcPending && canReview"
          type="button"
          class="font-medium text-primary-700 underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500"
          data-testid="strip-recalc-review"
          @click="emit('review')"
        >
          {{ t('finance.recalc.review') }}
        </button>
      </p>
    </div>
    <div class="p-4">
      <p class="text-xs font-medium text-fg-muted">{{ t('finance.student.kpiNext') }}</p>
      <p class="mt-1 text-2xl font-semibold text-fg" data-testid="kpi-next">
        {{ next ? formatDayMonth(next.date) : '—' }}
      </p>
      <p class="mt-1.5 min-h-5 text-xs text-fg-muted">
        {{
          next ? `${formatSom(next.left)} ${t('finance.money.unit')}` : t('finance.student.noDue')
        }}
      </p>
    </div>
    <div class="p-4">
      <p class="text-xs font-medium text-fg-muted">{{ t('finance.student.kpiYear') }}</p>
      <p class="mt-1 text-2xl font-semibold tabular-nums text-fg">{{ formatSom(yearPaid) }}</p>
      <div class="mt-2.5 flex items-center gap-2">
        <div
          class="h-2 flex-1 overflow-hidden rounded-full bg-surface-muted"
          role="progressbar"
          :aria-valuenow="percent"
          aria-valuemin="0"
          aria-valuemax="100"
          :aria-label="t('finance.student.kpiYear')"
        >
          <div class="h-full rounded-full bg-primary-600" :style="{ width: `${percent}%` }" />
        </div>
        <span class="text-xs tabular-nums text-fg-muted">{{ percent }}%</span>
      </div>
    </div>
  </div>
</template>
