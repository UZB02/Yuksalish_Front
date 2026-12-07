<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { formatSom } from '@/utils/money'

/** Qoldiq: musbat = qarz (qizil), manfiy = avans (yashil), 0 = neutral. Rang yolg'iz emas: so'z ham bor. */
const props = defineProps<{ balance: number; withUnit?: boolean }>()
const { t } = useI18n()
const tone = computed(() =>
  props.balance > 0 ? 'text-danger' : props.balance < 0 ? 'text-success' : 'text-fg-muted',
)
const label = computed(() =>
  props.balance > 0
    ? t('finance.balance.debt')
    : props.balance < 0
      ? t('finance.balance.advance')
      : t('finance.balance.zero'),
)
</script>

<template>
  <span :class="tone" class="whitespace-nowrap tabular-nums" data-testid="balance-text">
    <span class="font-semibold">{{ formatSom(Math.abs(balance)) }}</span>
    <span v-if="withUnit" class="ml-1">{{ t('finance.money.unit') }}</span>
    <span class="ml-1 text-xs font-medium">{{ label }}</span>
  </span>
</template>
