<script setup lang="ts">
import { computed } from 'vue'
import { usePhoto } from '@/lib/load'

const props = withDefaults(
  defineProps<{ name: string; photoPath?: string | null; size?: number }>(),
  {
    photoPath: null,
    size: 40,
  },
)

const url = usePhoto(() => props.photoPath)
const initials = computed(() =>
  props.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join(''),
)
</script>

<template>
  <span
    class="inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-soft font-semibold text-brand"
    :style="{ width: `${size}px`, height: `${size}px`, fontSize: `${Math.round(size * 0.38)}px` }"
    aria-hidden="true"
  >
    <img v-if="url" :src="url" alt="" class="h-full w-full object-cover" />
    <template v-else>{{ initials }}</template>
  </span>
</template>
