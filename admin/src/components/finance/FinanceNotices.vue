<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Building2, Info } from 'lucide-vue-next'
import { useFinanceAccess } from '@/composables/useFinanceAccess'

/** Superadmin maktab tanlamagan bo'lsa yoki maktabda Moliya o'chiq bo'lsa izoh (yozish tugmalari o'chiq). */
const { needsSchool, financeOff } = useFinanceAccess()
const { t } = useI18n()
</script>

<template>
  <div
    v-if="needsSchool"
    class="mb-4 flex items-start gap-3 rounded-xl border border-border bg-surface p-4 text-sm text-fg-muted"
    role="status"
    data-testid="notice-needs-school"
  >
    <Building2 class="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
    <p>{{ t('finance.needsSchool') }}</p>
  </div>
  <div
    v-else-if="financeOff"
    class="mb-4 flex items-start gap-3 rounded-xl border border-warning/40 bg-warning-soft p-4 text-sm text-fg"
    role="status"
    data-testid="notice-finance-off"
  >
    <Info class="mt-0.5 h-5 w-5 shrink-0 text-warning" aria-hidden="true" />
    <p>{{ t('finance.disabled.banner') }}</p>
  </div>
</template>
