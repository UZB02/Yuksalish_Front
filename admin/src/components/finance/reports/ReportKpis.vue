<script setup lang="ts">
export interface Kpi {
  key: string
  label: string
  value: string
  sub?: string
  tone?: 'default' | 'danger' | 'success'
}
defineProps<{ items: Kpi[] }>()
</script>

<template>
  <div
    class="mb-4 grid grid-cols-2 divide-x divide-border overflow-hidden rounded-xl border border-border bg-surface shadow-card lg:grid-cols-4"
    data-testid="report-kpis"
  >
    <div
      v-for="(k, i) in items"
      :key="k.key"
      class="p-4"
      :class="i >= 2 ? 'border-t border-border lg:border-t-0' : ''"
      :data-testid="`kpi-${k.key}`"
    >
      <p class="text-xs text-fg-muted">{{ k.label }}</p>
      <p
        class="mt-1 whitespace-nowrap text-lg font-semibold tabular-nums"
        :class="
          k.tone === 'danger' ? 'text-danger' : k.tone === 'success' ? 'text-success' : 'text-fg'
        "
      >
        {{ k.value }}
      </p>
      <p v-if="k.sub" class="text-xs text-fg-muted">{{ k.sub }}</p>
    </div>
  </div>
</template>
