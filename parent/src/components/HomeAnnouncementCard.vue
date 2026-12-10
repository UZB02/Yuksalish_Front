<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { apiPage } from '@/lib/http'
import type { Announcement, PageMeta } from '@/lib/types'

/**
 * Bosh sahifa tepasidagi "Yangi e'lon" kartasi: faqat o'qilmagan (muddati o'tmagan) e'lon bo'lsa.
 * Muhim e'lon birinchi, qolganlari yangilik tartibida. Xatoda karta shunchaki chiqmaydi.
 */
const { t } = useI18n()
const items = ref<Announcement[]>([])
const total = ref(0)

const top = computed(
  () => items.value.find((a) => a.importance === 'important') ?? items.value[0] ?? null,
)

onMounted(async () => {
  try {
    const r = await apiPage<Announcement[], PageMeta>(
      '/parent/announcements?filter=unread&limit=20',
    )
    items.value = r.data
    total.value = r.meta?.total ?? r.data.length
  } catch {
    items.value = []
  }
})
</script>

<template>
  <section
    v-if="top"
    class="hero space-y-1.5"
    :aria-label="t('ann.newTitle')"
    data-testid="home-ann"
  >
    <p class="flex flex-wrap items-center gap-2 text-xs font-medium text-brand-soft">
      <span
        v-if="top.importance === 'important'"
        class="rounded-full bg-bad px-2 py-0.5 text-[11px] font-bold uppercase text-brand-fg"
        data-testid="home-ann-important"
        >{{ t('ann.important') }}</span
      >
      {{ t('ann.newCount', { n: total }) }}
    </p>
    <h2 class="text-lg font-bold leading-snug [overflow-wrap:anywhere]">{{ top.title }}</h2>
    <p class="line-clamp-2 whitespace-pre-line text-sm text-brand-fg/80">{{ top.excerpt }}</p>
    <div class="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1">
      <RouterLink
        :to="`/announcements/${top.id}`"
        class="inline-flex min-h-11 items-center rounded-full bg-brand-soft px-5 text-sm font-bold text-brand"
        data-testid="home-ann-open"
        >{{ t('ann.open') }}</RouterLink
      >
      <RouterLink
        to="/announcements"
        class="inline-flex min-h-11 items-center text-sm font-semibold text-brand-soft"
        >{{ t('ann.all') }} →</RouterLink
      >
    </div>
  </section>
</template>
