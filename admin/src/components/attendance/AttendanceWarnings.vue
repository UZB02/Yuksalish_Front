<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { AlertTriangle, X } from 'lucide-vue-next'
import type { AttendanceWarning } from '@/api/types'
import { warningLines } from '@/utils/absence'

/**
 * Davomat saqlangach: yo'q deb belgilangan o'quvchilarning shu kundagi mavjud baholari.
 * Saqlash muvaffaqiyatli; baholar o'chirilmaydi, faqat reytingga kirmaydi.
 */
const props = defineProps<{ warnings: AttendanceWarning[] }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const lines = computed(() => warningLines(props.warnings, t))
</script>

<template>
  <div
    v-if="warnings.length"
    class="mb-3 rounded-lg border border-warning/60 bg-warning-soft p-3 text-sm text-warning"
    role="status"
    data-testid="attendance-warnings"
  >
    <div class="flex items-start justify-between gap-2">
      <p class="flex items-center gap-1.5 font-medium">
        <AlertTriangle class="h-4 w-4 shrink-0" aria-hidden="true" />
        {{ t('absenceGuard.warningTitle') }}
      </p>
      <button
        type="button"
        class="rounded p-0.5 hover:bg-black/5"
        :aria-label="t('common.close')"
        @click="emit('close')"
      >
        <X class="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
    <ul class="mt-1.5 list-disc space-y-0.5 pl-6">
      <li v-for="(l, i) in lines" :key="i">{{ l }}</li>
    </ul>
    <p class="mt-1.5 text-xs opacity-90">{{ t('absenceGuard.warningHint') }}</p>
  </div>
</template>
