<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { FinanceDiscount } from '@/api/finance.api'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { monthShort } from '@/utils/financeFormat'

/** Chegirmalar ro'yxati. `canRevoke` (faqat superadmin) bo'lsa faol chegirmada "Bekor qilish" tugmasi chiqadi. */
defineProps<{ items: FinanceDiscount[]; canRevoke?: boolean }>()
const emit = defineEmits<{ revoke: [discount: FinanceDiscount] }>()
const { t } = useI18n()
</script>

<template>
  <div>
    <p v-if="items.length === 0" class="py-6 text-center text-sm text-fg-muted">
      {{ t('finance.student.discountsEmpty') }}
    </p>
    <ul v-else class="divide-y divide-border" data-testid="discounts-list">
      <li
        v-for="d in items"
        :key="d.id"
        class="flex flex-wrap items-start justify-between gap-2 py-3"
      >
        <div class="min-w-0">
          <p class="text-sm font-medium text-fg">
            {{ d.percent }}% · {{ t(`finance.discountKinds.${d.kind}`) }}
          </p>
          <p class="text-xs text-fg-muted">
            {{ d.periods.map(monthShort).join(', ') }} · {{ d.reason }}
          </p>
          <p v-if="d.status === 'revoked' && d.revokeReason" class="text-xs text-fg-muted">
            {{ t('finance.student.revokedReason', { reason: d.revokeReason }) }}
          </p>
        </div>
        <div class="flex items-center gap-2">
          <BaseBadge :tone="d.status === 'active' ? 'success' : 'neutral'">
            {{ t(`finance.discountStatus.${d.status}`) }}
          </BaseBadge>
          <BaseButton
            v-if="canRevoke && d.status === 'active'"
            size="sm"
            variant="secondary"
            data-testid="discount-revoke"
            @click="emit('revoke', d)"
          >
            {{ t('finance.discount.revoke') }}
          </BaseButton>
        </div>
      </li>
    </ul>
  </div>
</template>
