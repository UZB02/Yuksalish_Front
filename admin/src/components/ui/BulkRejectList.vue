<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { AlertCircle } from 'lucide-vue-next'
import type { BulkItemError } from '@/utils/errors'

/** Ommaviy saqlash 400 bo'lganda: server rad etgan o'quvchilar ro'yxati (hech narsa yozilmagan). */
defineProps<{ items: BulkItemError[] }>()
const { t } = useI18n()
</script>

<template>
  <div
    v-if="items.length"
    class="mb-3 rounded-lg border border-danger/60 bg-danger-soft p-3 text-sm text-danger"
    role="alert"
    data-testid="bulk-reject"
  >
    <p class="flex items-center gap-1.5 font-medium">
      <AlertCircle class="h-4 w-4 shrink-0" aria-hidden="true" />
      {{ t('absenceGuard.rejectedTitle', { n: items.length }) }}
    </p>
    <ul class="mt-1.5 list-disc space-y-0.5 pl-6">
      <li v-for="it in items" :key="it.studentId">{{ it.message }}</li>
    </ul>
    <p class="mt-1.5 text-xs opacity-90">{{ t('absenceGuard.rejectedHint') }}</p>
  </div>
</template>
