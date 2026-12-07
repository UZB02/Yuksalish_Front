<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Printer, RefreshCw, Undo2, UserRound } from 'lucide-vue-next'
import type { DailyPayment, DailyReport } from '@/api/finance.api'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import DropdownMenu, { type DropdownItem } from '@/components/ui/DropdownMenu.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { formatTimeTashkent } from '@/utils/financeFormat'
import { formatSom } from '@/utils/money'

/** Kassa o'ng ustuni: "Bugungi tushum" — Naqd/Terminal/Jami + kunlik to'lovlar ro'yxati va "•••" menyu. */
const props = defineProps<{
  report: DailyReport | null
  loading?: boolean
  /** Xato matni (tayyor) */
  error?: string
  canReverse: (p: DailyPayment) => boolean
  canOpenStudent: boolean
}>()
const emit = defineEmits<{
  refresh: []
  print: [p: DailyPayment]
  student: [p: DailyPayment]
  reverse: [p: DailyPayment]
}>()
const { t } = useI18n()

/** Kassirlar bo'yicha yig'indi: naqd / terminal / jami (storno hisobga olingan sof kirim) */
const totals = computed(() => {
  const r = props.report
  const sum = (method: string) =>
    (r?.cashiers ?? []).reduce(
      (s, c) => s + (c.methods.find((m) => m.method === method)?.net ?? 0),
      0,
    )
  return {
    cash: sum('cash'),
    terminal: sum('card_terminal'),
    bank: sum('bank'),
    total: r?.total.net ?? 0,
  }
})

function menuItems(p: DailyPayment): DropdownItem[] {
  const items: DropdownItem[] = []
  if (p.receiptNo) items.push({ key: 'print', label: t('finance.cash.print'), icon: Printer })
  if (props.canOpenStudent)
    items.push({ key: 'student', label: t('finance.cash.openStudent'), icon: UserRound })
  if (props.canReverse(p))
    items.push({
      key: 'reverse',
      label: t('finance.reverse.menu'),
      icon: Undo2,
      danger: true,
      separator: true,
    })
  return items
}

function onSelect(p: DailyPayment, key: string) {
  if (key === 'print') emit('print', p)
  else if (key === 'student') emit('student', p)
  else if (key === 'reverse') emit('reverse', p)
}
</script>

<template>
  <section
    class="rounded-xl border border-border bg-surface p-4 shadow-card"
    aria-labelledby="today-title"
    data-testid="today-panel"
  >
    <div class="mb-3 flex items-center justify-between gap-2">
      <h2 id="today-title" class="text-base font-semibold text-fg">
        {{ t('finance.cash.todayTitle') }}
      </h2>
      <button
        type="button"
        class="rounded-lg p-1.5 text-fg-muted hover:bg-surface-muted hover:text-fg focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500"
        :aria-label="t('finance.refresh')"
        :title="t('finance.refresh')"
        @click="emit('refresh')"
      >
        <RefreshCw class="h-4 w-4" :class="loading && 'animate-spin'" aria-hidden="true" />
      </button>
    </div>

    <div class="grid grid-cols-3 gap-2" data-testid="today-totals">
      <div class="rounded-lg bg-surface-muted p-2.5">
        <p class="text-xs text-fg-muted">{{ t('finance.methods.cash') }}</p>
        <p class="mt-0.5 text-sm font-semibold tabular-nums text-fg">
          {{ formatSom(totals.cash) }}
        </p>
      </div>
      <div class="rounded-lg bg-surface-muted p-2.5">
        <p class="text-xs text-fg-muted">{{ t('finance.methods.card_terminal') }}</p>
        <p class="mt-0.5 text-sm font-semibold tabular-nums text-fg">
          {{ formatSom(totals.terminal) }}
        </p>
      </div>
      <div class="rounded-lg bg-primary-50 p-2.5">
        <p class="text-xs text-primary-700">{{ t('finance.cash.total') }}</p>
        <p class="mt-0.5 text-sm font-semibold tabular-nums text-primary-700">
          {{ formatSom(totals.total) }}
        </p>
      </div>
    </div>

    <p v-if="error" class="mt-3 rounded-lg bg-danger-soft p-3 text-sm text-danger" role="alert">
      {{ error }}
    </p>

    <div v-if="loading && !report" class="mt-3 space-y-2">
      <Skeleton v-for="n in 4" :key="n" class="h-12 w-full" />
    </div>
    <p
      v-else-if="report && report.payments.length === 0"
      class="mt-4 text-center text-sm text-fg-muted"
    >
      {{ t('finance.cash.todayEmpty') }}
    </p>
    <ul v-else-if="report" class="mt-3 divide-y divide-border" data-testid="today-list">
      <li
        v-for="p in report.payments"
        :key="p.id"
        class="flex items-center gap-2 py-2.5"
        data-testid="today-row"
      >
        <div class="min-w-0 flex-1" :class="p.reversed && 'text-fg-muted line-through'">
          <p class="truncate text-sm font-medium text-fg" :class="p.reversed && 'text-fg-muted'">
            {{ p.studentName ?? '—' }}
          </p>
          <p class="truncate text-xs text-fg-muted">
            {{ p.receiptNo ?? '—' }} · {{ formatTimeTashkent(p.time) }}
            <template v-if="p.method"> · {{ t(`finance.methods.${p.method}`) }}</template>
          </p>
        </div>
        <BaseBadge v-if="p.reversed" tone="neutral">{{ t('finance.reverse.badge') }}</BaseBadge>
        <BaseBadge v-else-if="p.type === 'refund'" tone="warning">
          {{ t('finance.types.refund') }}
        </BaseBadge>
        <span
          class="shrink-0 text-sm font-semibold tabular-nums"
          :class="
            p.reversed
              ? 'text-fg-muted line-through'
              : p.type === 'refund'
                ? 'text-danger'
                : 'text-fg'
          "
        >
          {{ p.type === 'refund' ? '−' : '' }}{{ formatSom(p.amount) }}
        </span>
        <DropdownMenu
          v-if="menuItems(p).length"
          :items="menuItems(p)"
          :label="t('finance.cash.rowActions', { name: p.studentName ?? p.receiptNo ?? '' })"
          trigger-test-id="today-menu"
          @select="onSelect(p, $event)"
        />
        <span v-else class="w-8 shrink-0" aria-hidden="true" />
      </li>
    </ul>
    <p v-if="report?.paymentsTruncated" class="mt-2 text-xs text-fg-muted">
      {{ t('finance.cash.truncated') }}
    </p>
  </section>
</template>
