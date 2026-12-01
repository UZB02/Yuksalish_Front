<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import Icon from './Icon.vue'

const props = defineProps<{ open: boolean; title: string }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const panel = ref<HTMLElement | null>(null)

watch(
  () => props.open,
  async (v) => {
    if (v) {
      await nextTick()
      panel.value?.focus()
    }
  },
)
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-40 flex items-end justify-center"
      @keydown.esc="emit('close')"
    >
      <div class="absolute inset-0 bg-black/50" aria-hidden="true" @click="emit('close')" />
      <div
        ref="panel"
        role="dialog"
        aria-modal="true"
        :aria-label="title"
        tabindex="-1"
        class="relative max-h-[85vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-surface pb-[max(1rem,env(safe-area-inset-bottom))] outline-none"
      >
        <div class="sticky top-0 flex items-center justify-between bg-surface px-4 pb-2 pt-4">
          <h2 class="text-lg font-bold">{{ title }}</h2>
          <button
            type="button"
            class="flex h-11 w-11 items-center justify-center rounded-full text-fg-soft"
            :aria-label="t('common.close')"
            @click="emit('close')"
          >
            <Icon name="close" />
          </button>
        </div>
        <div class="px-4 pb-2">
          <slot />
        </div>
      </div>
    </div>
  </Teleport>
</template>
