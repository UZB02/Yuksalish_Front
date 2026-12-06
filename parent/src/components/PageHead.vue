<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { currentChild } from '@/stores/children'
import ChildSheet from './ChildSheet.vue'

defineProps<{ title: string }>()
const { t } = useI18n()
const sheet = ref(false)
const child = computed(() => currentChild())
</script>

<template>
  <header class="flex items-start justify-between gap-3">
    <div class="min-w-0">
      <button
        v-if="child"
        type="button"
        class="block max-w-full truncate rounded-lg text-left text-sm text-fg-soft"
        :aria-label="t('child.choose')"
        aria-haspopup="dialog"
        @click="sheet = true"
      >
        {{ child.fullName }} · {{ child.className }}
      </button>
      <h1 class="text-2xl font-bold leading-tight [overflow-wrap:anywhere]">{{ title }}</h1>
    </div>
    <div class="shrink-0"><slot :open-sheet="() => (sheet = true)" /></div>
    <ChildSheet :open="sheet" @close="sheet = false" />
  </header>
</template>
