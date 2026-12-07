<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Printer, Undo2 } from 'lucide-vue-next'
import type { LedgerRow } from '@/api/finance.api'
import type { ApiMeta } from '@/api/types'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import BasePagination from '@/components/ui/BasePagination.vue'
import DropdownMenu, { type DropdownItem } from '@/components/ui/DropdownMenu.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { formatDayTimeTashkent, shortName } from '@/utils/financeFormat'
import { formatSignedSom, formatSom } from '@/utils/money'

/**
 * O'quvchi jurnali (o'zgarmas): sahifalangan, har qatorda keyingi qoldiq (balanceAfter) va kim yozgani.
 * Storno qilingan yozuv chizilgan + belgi; xato yozuv o'chirilmaydi, teskari yozuv (storno) qo'shiladi.
 */
const props = defineProps<{
  rows: LedgerRow[]
  meta: ApiMeta | null
  loading?: boolean
  error?: string
  canReverse: (r: LedgerRow) => boolean
}>()
const emit = defineEmits<{ page: [page: number]; reverse: [r: LedgerRow]; print: [r: LedgerRow] }>()
const { t } = useI18n()

const byId = computed(() => new Map(props.rows.map((r) => [r.id, r])))

function actionLabel(r: LedgerRow): string {
  const base = t(`finance.types.${r.type}`)
  if (r.type === 'payment' || r.type === 'refund') {
    const parts = [base]
    if (r.method) parts.push(t(`finance.methods.${r.method}`))
    if (r.receiptNo) parts.push(r.receiptNo)
    return parts.join(' · ')
  }
  if ((r.type === 'charge' || r.type === 'discount') && r.period) return `${base} · ${r.period}`
  return base
}
/** Storno qatori: sabab va qaysi kvitansiyaga tegishli (sahifada bo'lsa) */
function reasonOf(r: LedgerRow): string | null {
  if (r.type !== 'reversal') return r.note
  const orig = r.reversesId ? byId.value.get(r.reversesId) : null
  const parts = [r.note, orig?.receiptNo ? `→ ${orig.receiptNo}` : null].filter(Boolean)
  return parts.length ? parts.join(' ') : null
}

function menuItems(r: LedgerRow): DropdownItem[] {
  const items: DropdownItem[] = []
  if ((r.type === 'payment' || r.type === 'refund') && r.receiptNo)
    items.push({ key: 'print', label: t('finance.cash.print'), icon: Printer })
  if (props.canReverse(r))
    items.push({
      key: 'reverse',
      label: t('finance.reverse.menu'),
      icon: Undo2,
      danger: true,
      separator: items.length > 0,
    })
  return items
}
function onSelect(r: LedgerRow, key: string) {
  if (key === 'print') emit('print', r)
  else if (key === 'reverse') emit('reverse', r)
}
</script>

<template>
  <div>
    <p class="mb-2 text-xs text-fg-muted">{{ t('finance.student.ledgerNote') }}</p>
    <p v-if="error" class="mb-2 rounded-lg bg-danger-soft p-3 text-sm text-danger" role="alert">
      {{ error }}
    </p>
    <div v-if="loading && rows.length === 0" class="space-y-2">
      <Skeleton v-for="n in 5" :key="n" class="h-10 w-full" />
    </div>
    <p v-else-if="rows.length === 0 && !error" class="py-6 text-center text-sm text-fg-muted">
      {{ t('finance.student.ledgerEmpty') }}
    </p>
    <div v-else class="overflow-x-auto">
      <table class="w-full min-w-[640px] text-sm" data-testid="ledger-table">
        <thead>
          <tr class="border-b border-border text-left text-xs text-fg-muted">
            <th scope="col" class="py-2 pr-3 font-medium">{{ t('finance.student.colDate') }}</th>
            <th scope="col" class="py-2 pr-3 font-medium">{{ t('finance.student.colAction') }}</th>
            <th scope="col" class="py-2 pr-3 font-medium">{{ t('finance.student.colWho') }}</th>
            <th scope="col" class="py-2 pr-3 text-right font-medium">
              {{ t('finance.student.colAmount') }}
            </th>
            <th scope="col" class="py-2 pr-3 text-right font-medium">
              {{ t('finance.student.colBalance') }}
            </th>
            <th scope="col" class="w-10 py-2">
              <span class="sr-only">{{ t('common.actions') }}</span>
            </th>
          </tr>
        </thead>
        <tbody class="divide-y divide-border">
          <tr v-for="r in rows" :key="r.id" data-testid="ledger-row" :data-reversed="r.reversed">
            <td class="whitespace-nowrap py-2.5 pr-3 text-fg-muted">
              {{ formatDayTimeTashkent(r.createdAt) }}
            </td>
            <td class="py-2.5 pr-3" :class="r.reversed && 'text-fg-muted line-through'">
              <span class="font-medium" :class="!r.reversed && 'text-fg'">{{
                actionLabel(r)
              }}</span>
              <span v-if="reasonOf(r)" class="block text-xs text-fg-muted">{{ reasonOf(r) }}</span>
            </td>
            <td class="py-2.5 pr-3 text-fg-muted">
              {{ r.createdByName ? shortName(r.createdByName) : t('finance.student.system') }}
            </td>
            <td
              class="whitespace-nowrap py-2.5 pr-3 text-right font-medium tabular-nums"
              :class="[
                r.amount < 0 ? 'text-success' : 'text-fg',
                r.reversed && '!text-fg-muted line-through',
              ]"
            >
              {{ formatSignedSom(r.amount) }}
            </td>
            <td class="whitespace-nowrap py-2.5 pr-3 text-right tabular-nums text-fg-muted">
              {{ formatSom(r.balanceAfter) }}
            </td>
            <td class="py-2.5 text-right">
              <BaseBadge v-if="r.reversed" tone="neutral">{{
                t('finance.reverse.badge')
              }}</BaseBadge>
              <DropdownMenu
                v-else-if="menuItems(r).length"
                :items="menuItems(r)"
                :label="t('finance.cash.rowActions', { name: actionLabel(r) })"
                trigger-test-id="ledger-menu"
                @select="onSelect(r, $event)"
              />
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <BasePagination
      v-if="meta && meta.totalPages > 1"
      :page="meta.page"
      :total-pages="meta.totalPages"
      :total="meta.total"
      :limit="meta.limit"
      @change="emit('page', $event)"
    />
  </div>
</template>
