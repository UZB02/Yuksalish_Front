<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { CheckCircle2, Printer, X } from 'lucide-vue-next'
import BaseButton from '@/components/ui/BaseButton.vue'
import type { ReceivedPayment } from '@/composables/useCashierPayment'
import { formatSom } from '@/utils/money'
import BalanceText from './BalanceText.vue'

/** To'lov muvaffaqiyatli qabul qilingach: yashil banner + "Chop etish" (avtomatik chop yo'q). */
defineProps<{ received: ReceivedPayment; printing?: boolean }>()
const emit = defineEmits<{ print: []; close: [] }>()
const { t } = useI18n()
</script>

<template>
  <div
    class="flex items-start gap-3 rounded-xl border border-success/30 bg-success-soft p-4"
    role="status"
    data-testid="received-banner"
  >
    <CheckCircle2 class="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden="true" />
    <div class="min-w-0 flex-1 text-sm">
      <p class="font-semibold text-fg">
        {{ t('finance.cash.receivedTitle', { amount: formatSom(received.amount) }) }}
        · {{ received.studentName }}
      </p>
      <p class="mt-0.5 text-fg-muted">
        <span v-if="received.receiptNo">
          {{ t('finance.cash.receiptNo', { no: received.receiptNo }) }} ·
        </span>
        <span v-if="received.method">{{ t(`finance.methods.${received.method}`) }} · </span>
        {{ t('finance.cash.balanceAfter') }}
        <BalanceText :balance="received.balance" />
      </p>
    </div>
    <BaseButton
      variant="secondary"
      size="sm"
      :loading="printing"
      data-testid="received-print"
      @click="emit('print')"
    >
      <Printer class="h-4 w-4" aria-hidden="true" />
      {{ t('finance.cash.print') }}
    </BaseButton>
    <button
      type="button"
      class="rounded-lg p-1.5 text-fg-muted hover:bg-surface hover:text-fg focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500"
      :aria-label="t('common.close')"
      data-testid="received-close"
      @click="emit('close')"
    >
      <X class="h-4 w-4" aria-hidden="true" />
    </button>
  </div>
</template>
