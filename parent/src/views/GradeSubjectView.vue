<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import StateBox from '@/components/StateBox.vue'
import { weekdayDayMonth } from '@/lib/dates'
import { useChildLoad } from '@/lib/load'
import type { GradeDetail } from '@/lib/types'
import { fmtAvg, gradeBar, gradeClass, periodLabel } from '@/lib/ui'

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
</script>

<template>
  <StateBox :loading="loading && !data" :error="error" :hidden="hidden" @retry="reload">
    <div v-if="data" class="space-y-4">
      <div class="card">
        <h2 class="text-xl font-bold">{{ data.subject.name }}</h2>
        <p v-if="period" class="text-sm text-fg-soft">{{ periodLabel(period, t) }}</p>
        <div class="mt-3 flex items-end justify-between">
          <div>
            <p class="text-sm text-fg-soft">{{ t('grades.average') }}</p>
            <p class="text-4xl font-extrabold">{{ fmtAvg(data.average) }}</p>
          </div>
          <p class="text-sm text-fg-soft">{{ t('grades.count', { n: data.count }) }}</p>
        </div>
        <p v-if="data.teacherNames.length" class="mt-2 text-sm text-fg-soft">
          {{ data.teacherNames.join(', ') }}
        </p>
      </div>

      <div class="card space-y-2" role="img" :aria-label="t('grades.distribution')">
        <div v-for="b in BARS" :key="b" class="flex items-center gap-3">
          <span class="w-5 text-center font-bold">{{ b }}</span>
          <span class="h-3 flex-1 overflow-hidden rounded-full bg-muted">
            <span
              class="block h-full rounded-full"
              :class="gradeBar(Number(b))"
              :style="{ width: `${(data.distribution[b] / max) * 100}%` }"
            />
          </span>
          <span class="w-6 text-right text-sm text-fg-soft">{{ data.distribution[b] }}</span>
        </div>
      </div>

      <p v-if="!data.grades.length" class="card py-8 text-center text-fg-soft">
        {{ t('grades.empty') }}
      </p>
      <ul v-else class="card divide-y divide-line p-0">
        <li v-for="(g, i) in data.grades" :key="i" class="row">
          <span
            class="flex h-11 w-11 items-center justify-center rounded-xl text-xl font-bold"
            :class="gradeClass(g.value)"
            >{{ g.value }}</span
          >
          <span class="min-w-0 flex-1">
            <span class="block font-medium">{{ weekdayDayMonth(g.date, t) }}</span>
            <span v-if="g.lessonNo" class="block text-sm text-fg-soft">{{
              t('common.lessonNo', { n: g.lessonNo })
            }}</span>
            <span v-if="g.comment" class="block text-sm text-fg-soft">{{ g.comment }}</span>
          </span>
        </li>
      </ul>
      <p v-if="data.truncated" class="text-center text-sm text-fg-soft">
        {{ t('grades.truncated') }}
      </p>
    </div>
  </StateBox>
</template>
