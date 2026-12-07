<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { MonthStatus, StudentMonths } from '@/api/finance.api'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import { formatDate } from '@/utils/format'
import { monthShort } from '@/utils/financeFormat'
import { formatSom } from '@/utils/money'

/** "Hisoblashlar": oylar bo'yicha hisoblangan va to'langan (to'lovlar eng eski oydan yopiladi). */
defineProps<{ data: StudentMonths }>()
const { t } = useI18n()
const TONE: Record<MonthStatus, 'success' | 'warning' | 'danger' | 'primary' | 'neutral'> = {
  paid: 'success',
  partial: 'warning',
  debt: 'danger',
  current: 'primary',
  future: 'neutral',
  none: 'neutral',
}
</script>

<template>
  <div class="overflow-x-auto">
    <table class="w-full min-w-[520px] text-sm" data-testid="months-table">
      <thead>
        <tr class="border-b border-border text-left text-xs text-fg-muted">
          <th scope="col" class="py-2 pr-3 font-medium">{{ t('finance.student.colMonth') }}</th>
          <th scope="col" class="py-2 pr-3 text-right font-medium">
            {{ t('finance.student.colDue') }}
          </th>
          <th scope="col" class="py-2 pr-3 text-right font-medium">
            {{ t('finance.student.colPaid') }}
          </th>
          <th scope="col" class="py-2 pr-3 font-medium">{{ t('finance.student.colDeadline') }}</th>
          <th scope="col" class="py-2 font-medium">{{ t('finance.student.colStatus') }}</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-border">
        <tr v-if="data.opening">
          <td class="py-2.5 pr-3 font-medium text-fg">{{ t('finance.student.opening') }}</td>
          <td class="py-2.5 pr-3 text-right tabular-nums">{{ formatSom(data.opening.due) }}</td>
          <td class="py-2.5 pr-3 text-right tabular-nums">{{ formatSom(data.opening.paid) }}</td>
          <td class="py-2.5 pr-3 text-fg-muted">—</td>
          <td class="py-2.5">
            <BaseBadge :tone="data.opening.paid >= data.opening.due ? 'success' : 'danger'">
              {{ t(`finance.months.${data.opening.paid >= data.opening.due ? 'paid' : 'debt'}`) }}
            </BaseBadge>
          </td>
        </tr>
        <tr v-for="m in data.months" :key="m.period" data-testid="months-row">
          <td class="py-2.5 pr-3 font-medium text-fg">
            {{ monthShort(m.period) }} {{ m.period.slice(0, 4) }}
          </td>
          <td class="py-2.5 pr-3 text-right tabular-nums">{{ formatSom(m.due) }}</td>
          <td class="py-2.5 pr-3 text-right tabular-nums">{{ formatSom(m.paid) }}</td>
          <td class="py-2.5 pr-3 text-fg-muted">{{ formatDate(m.dueDate) }}</td>
          <td class="py-2.5">
            <BaseBadge :tone="TONE[m.status]">{{ t(`finance.months.${m.status}`) }}</BaseBadge>
          </td>
        </tr>
      </tbody>
    </table>
    <p v-if="data.advance > 0" class="mt-3 text-sm text-success">
      {{ t('finance.student.advanceLine', { amount: formatSom(data.advance) }) }}
    </p>
    <p
      v-if="data.months.length === 0 && !data.opening"
      class="py-6 text-center text-sm text-fg-muted"
    >
      {{ t('finance.student.monthsEmpty') }}
    </p>
  </div>
</template>
