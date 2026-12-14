<script setup lang="ts">
import { onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { TriangleAlert } from 'lucide-vue-next'
import { useAuthStore } from '@/stores/auth'
import { useMyActivityStore } from '@/stores/myActivity'

/** O'qituvchi layoutida: o'qilmagan (seenAt yo'q) ogohlantirish bo'lsa ko'rinadi */
const { t } = useI18n()
const auth = useAuthStore()
const store = useMyActivityStore()

onMounted(() => {
  if (auth.role === 'teacher') void store.refreshQuiet()
})
</script>

<template>
  <div
    v-if="auth.role === 'teacher' && store.unseen.length > 0"
    role="status"
    class="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-warning/40 bg-warning-soft px-4 py-3 text-sm text-fg print:hidden"
    data-testid="warning-banner"
  >
    <TriangleAlert class="h-5 w-5 shrink-0 text-warning" aria-hidden="true" />
    <span class="min-w-0 flex-1">{{
      t('teacherActivity.mine.banner', { n: store.unseen.length })
    }}</span>
    <RouterLink
      :to="{ name: 'my-activity' }"
      class="rounded-lg bg-surface px-3 py-1.5 font-medium text-primary-700 ring-1 ring-border hover:bg-surface-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600"
      data-testid="warning-banner-link"
    >
      {{ t('teacherActivity.mine.open') }}
    </RouterLink>
  </div>
</template>
