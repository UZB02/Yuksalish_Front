<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { currentChild } from '@/stores/children'
import AnnouncementBell from './AnnouncementBell.vue'
import ChildSheet from './ChildSheet.vue'
import Icon from './Icon.vue'

/**
 * Sahifa sarlavhasi (C dizayn): [orqaga] · farzand qatori · katta sarlavha · o'ng slot.
 * `sub` berilsa farzand qatori o'rniga oddiy matn chiqadi (masalan, Profil).
 */
const props = defineProps<{ title: string; back?: boolean; sub?: string; noBell?: boolean }>()
const { t } = useI18n()
const router = useRouter()
const sheet = ref(false)
const child = computed(() => currentChild())
const showChild = computed(() => !props.sub && !!child.value)

function goBack() {
  if (window.history.state?.back) router.back()
  else void router.replace('/')
}
</script>

<template>
  <header class="flex items-center justify-between gap-3">
    <button
      v-if="back"
      type="button"
      class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-line bg-surface"
      :aria-label="t('common.back')"
      @click="goBack"
    >
      <Icon name="back" class="!h-5 !w-5" />
    </button>
    <div class="min-w-0 flex-1">
      <p v-if="sub" class="truncate text-sm text-fg-soft">{{ sub }}</p>
      <button
        v-else-if="showChild && child"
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
    <div class="flex shrink-0 items-center gap-2">
      <slot :open-sheet="() => (sheet = true)" />
      <AnnouncementBell v-if="!noBell" />
    </div>
    <ChildSheet :open="sheet" @close="sheet = false" />
  </header>
</template>
