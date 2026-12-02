<script setup lang="ts">
/** Foiz + ingichka progress chiziq (qamrov jadvali uchun) */
defineProps<{ value: number; label: string }>()
</script>

<template>
  <div class="min-w-[4.5rem]">
    <span class="text-sm font-medium text-fg">{{ value }}%</span>
    <div
      class="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-surface-muted"
      role="progressbar"
      :aria-label="label"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-valuenow="value"
    >
      <div
        class="h-full rounded-full bg-primary-600"
        :style="{ width: `${Math.min(100, Math.max(0, value))}%` }"
      />
    </div>
  </div>
</template>
