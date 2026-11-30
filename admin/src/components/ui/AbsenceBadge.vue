<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { UserX } from 'lucide-vue-next'
import type { AbsenceCategory } from '@/utils/absence'

/** "Yo'q" belgisi (sababli / sababsiz) + tooltip: baho/xulq qo'yib bo'lmasligini tushuntiradi. */
const props = defineProps<{ category: AbsenceCategory; target: 'grade' | 'score' }>()
const { t } = useI18n()

const kind = computed(() =>
  t(props.category === 'absent_excused' ? 'absenceGuard.excused' : 'absenceGuard.unexcused'),
)
const tip = computed(() =>
  t(props.target === 'grade' ? 'absenceGuard.gradeLocked' : 'absenceGuard.scoreLocked', {
    kind: kind.value,
  }),
)
</script>

<template>
  <span
    class="inline-flex items-center gap-1 rounded-full bg-warning-soft px-2 py-0.5 text-xs font-medium text-warning"
    :title="tip"
    :aria-label="tip"
    role="img"
    data-testid="absence-badge"
    :data-category="category"
  >
    <UserX class="h-3.5 w-3.5" aria-hidden="true" />
    {{ t('absenceGuard.badge') }}
  </span>
</template>
