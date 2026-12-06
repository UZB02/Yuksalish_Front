<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import PageHead from '@/components/PageHead.vue'
import StateBox from '@/components/StateBox.vue'
import { weekdayDayMonth } from '@/lib/dates'
import { useChildLoad } from '@/lib/load'
import type { GradeDetail } from '@/lib/types'
import { fmtAvg, gradeClass, periodLabel } from '@/lib/ui'
import { currentChild } from '@/stores/children'

const { t } = useI18n()
const route = useRoute()
const period = computed(() => String(route.query.period ?? ''))
const { data, loading, error, hidden, reload } = useChildLoad<GradeDetail>(
  (id) =>
    `/parent/children/${id}/grades/${encodeURIComponent(String(route.params.subjectId))}${period.value ? `?period=${encodeURIComponent(period.value)}` : ''}`,
  { section: 'grades' },
)
const max = computed(() => Math.max(1, ...Object.values(data.value?.distribution ?? { 2: 0 })))
const BARS = ['5', '4', '3', '2'] as const
const sub = computed(() => {
  const c = currentChild()
  return c && period.value ? `${c.fullName} · ${periodLabel(period.value, t)}` : undefined
})
</script>

<template>
  <div class="space-y-4">
    <PageHead :title="data?.subject.name ?? t('grades.subject')" :sub="sub" back />

    <StateBox :loading="loading && !data" :error="error" :hidden="hidden" @retry="reload">
      <div v-if="data" class="space-y-4">
        <section class="hero space-y-3">
          <div class="flex items-end justify-between gap-3">
            <div>
              <p class="hero-sub text-sm">{{ t('grades.subjectAvg') }}</p>
              <p class="text-5xl font-extrabold leading-tight">{{ fmtAvg(data.average) }}</p>
            </div>
            <span
              class="mb-2 shrink-0 rounded-full bg-brand-soft px-2 py-0.5 text-xs font-semibold text-brand"
              >{{ t('grades.countShort', { n: data.count }) }}</span
            >
          </div>
          <ul class="grid grid-cols-4 gap-2" role="img" :aria-label="t('grades.distribution')">
            <li v-for="b in BARS" :key="b" class="hero-in px-2 py-2 text-center">
              <span class="block text-lg font-bold">{{ data.distribution[b] }}</span>
              <span class="my-1 block h-1 overflow-hidden rounded-full bg-brand-fg/15">
                <span
                  class="block h-full rounded-full bg-brand-soft"
                  :style="{ width: `${(data.distribution[b] / max) * 100}%` }"
                />
              </span>
              <span class="hero-sub block text-xs">{{ t('grades.gradeN', { n: b }) }}</span>
            </li>
          </ul>
          <p v-if="data.teacherNames.length" class="hero-sub text-sm">
            {{ data.teacherNames.join(', ') }}
          </p>
        </section>

        <section class="space-y-2">
          <h2 class="text-lg font-bold">{{ t('grades.history') }}</h2>
          <p v-if="!data.grades.length" class="card py-8 text-center text-fg-soft">
            {{ t('grades.empty') }}
          </p>
          <ul v-else class="card divide-y divide-line px-1 py-1">
            <li v-for="(g, i) in data.grades" :key="i" class="row">
              <span
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-lg font-bold"
                :class="gradeClass(g.value)"
                >{{ g.value }}</span
              >
              <span class="min-w-0 flex-1">
                <span class="block font-semibold"
                  >{{ weekdayDayMonth(g.date, t)
                  }}<template v-if="g.lessonNo">
                    · {{ t('common.lessonNo', { n: g.lessonNo }) }}</template
                  ></span
                >
                <span v-if="g.comment" class="block text-sm text-fg-soft">{{ g.comment }}</span>
              </span>
            </li>
          </ul>
          <p v-if="data.truncated" class="text-center text-sm text-fg-soft">
            {{ t('grades.truncated') }}
          </p>
        </section>
      </div>
    </StateBox>
  </div>
</template>
