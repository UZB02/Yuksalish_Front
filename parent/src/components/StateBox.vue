<script setup lang="ts">
import { useI18n } from 'vue-i18n'

defineProps<{
  loading?: boolean
  error?: boolean
  hidden?: boolean
  empty?: boolean
  emptyText?: string
}>()
const emit = defineEmits<{ retry: [] }>()
const { t } = useI18n()
</script>

<template>
  <div v-if="loading" class="space-y-3" role="status" :aria-label="t('common.loading')">
    <div class="h-20 animate-pulse rounded-2xl bg-muted" />
    <div class="h-20 animate-pulse rounded-2xl bg-muted" />
    <div class="h-20 animate-pulse rounded-2xl bg-muted" />
  </div>
  <div v-else-if="hidden" class="card py-8 text-center text-fg-soft">
    {{ t('common.sectionOff') }}
  </div>
  <div v-else-if="error" class="card space-y-3 py-6 text-center" role="alert">
    <p class="text-fg-soft">{{ t('err.generic') }}</p>
    <button type="button" class="btn-ghost" @click="emit('retry')">{{ t('common.retry') }}</button>
  </div>
  <div v-else-if="empty" class="card py-8 text-center text-fg-soft">{{ emptyText }}</div>
  <slot v-else />
</template>
