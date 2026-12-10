<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { ann } from '@/stores/announcements'
import Icon from './Icon.vue'

/** Qo'ng'iroqcha: o'qilmagan e'lonlar soni nishoni, bosilsa /announcements */
const { t } = useI18n()
const router = useRouter()
const count = computed(() => ann.unread)
const label = computed(() =>
  count.value > 0 ? t('ann.bellUnread', { n: count.value }) : t('ann.title'),
)
</script>

<template>
  <button
    type="button"
    class="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-brand"
    :aria-label="label"
    data-testid="ann-bell"
    @click="router?.push('/announcements')"
  >
    <Icon name="bell" />
    <span
      v-if="count > 0"
      class="absolute -right-1 -top-1 min-w-5 rounded-full border-2 border-page bg-bad px-1 text-center text-[11px] font-bold leading-4 text-brand-fg"
      data-testid="ann-bell-badge"
      aria-hidden="true"
      >{{ count > 99 ? '99+' : count }}</span
    >
  </button>
</template>
