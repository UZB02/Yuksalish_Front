<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { clip } from '@/lib/homework'
import { api } from '@/lib/http'
import type { HomeworkList } from '@/lib/types'
import { kids } from '@/stores/children'

/**
 * Bosh sahifa: ertaga topshiriladigan vazifalar. Faqat summary `homework.count > 0` bo'lsa chiqadi.
 * Matnlar ro'yxatdan olinadi; u yuklanmasa summary dagi fan nomlari ko'rsatiladi.
 */
const { t } = useI18n()
const brief = computed(() => kids.summary?.homework ?? null)
const list = ref<HomeworkList | null>(null)
let seq = 0

async function load() {
  const mine = ++seq
  list.value = null
  const b = brief.value
  if (!b?.count || !kids.currentId) return
  try {
    const r = await api<HomeworkList>(
      `/parent/children/${kids.currentId}/homework?from=${b.date}&to=${b.date}`,
    )
    if (mine === seq) list.value = r
  } catch {
    /* fan nomlari bilan qoladi */
  }
}
watch(() => [kids.currentId, brief.value?.date, brief.value?.count], load, { immediate: true })

const rows = computed(() =>
  list.value
    ? list.value.items.map((i) => ({
        key: i.id,
        subject: [i.subject.name, i.teacherName?.split(' ')[0]].filter(Boolean).join(' · '),
        text: clip(i.text, 32),
        files: i.attachments.length,
      }))
    : (brief.value?.subjects ?? []).map((s) => ({ key: s, subject: s, text: '', files: 0 })),
)
</script>

<template>
  <RouterLink v-if="brief?.count" to="/homework" class="hero block" data-testid="home-homework">
    <h2 class="hero-sub text-xs">📚 {{ t('homework.cardTitle', { n: brief.subjects.length }) }}</h2>
    <ul class="mt-1">
      <li
        v-for="r in rows"
        :key="r.key"
        class="flex items-baseline justify-between gap-3 border-t border-brand-fg/20 py-1.5 text-sm first:border-t-0"
      >
        <span class="shrink-0 font-medium">{{ r.subject }}</span>
        <span class="min-w-0 truncate text-right">
          {{ r.text }}
          <template v-if="r.files">📎 {{ t('homework.files', { n: r.files }) }}</template>
        </span>
      </li>
    </ul>
    <span class="mt-2 flex items-center gap-1 text-sm font-semibold"
      >{{ t('homework.all') }} ›</span
    >
  </RouterLink>
</template>
