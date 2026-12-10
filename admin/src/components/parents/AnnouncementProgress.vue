<script setup lang="ts">
import { computed } from 'vue'
import { pct } from '@/utils/announcements'

const props = defineProps<{ value: number; total: number; label: string; showPct?: boolean }>()
const percent = computed(() => pct(props.value, props.total))
</script>

<template>
  <div class="min-w-[7rem]" role="group" :aria-label="label">
    <div class="text-sm text-fg">
      <span class="font-medium">{{ value }}</span>
      <span v-if="showPct && percent !== null" class="text-fg-muted"> ({{ percent }}%)</span>
      <span v-else class="text-fg-muted"> / {{ total }}</span>
    </div>
    <div
      class="mt-1 h-1.5 w-24 overflow-hidden rounded-full bg-surface-muted"
      role="progressbar"
      :aria-valuenow="percent ?? 0"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-label="label"
    >
      <div class="h-full rounded-full bg-success" :style="{ width: `${percent ?? 0}%` }" />
    </div>
  </div>
</template>
