<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Info } from 'lucide-vue-next'
import type { ExamBlockGroupStats, ExamResultBlockHeader } from '@/api/types'

/**
 * Guruh kesimi (guruhli blok bor imtihon): guruh, o'qituvchi, o'quvchilar, o'rtacha ball / maksimal, o'rtacha foiz.
 * Maksimal ball guruhlarda farq qilsa (savollar soni teng emas) taqqoslash foiz bo'yicha ekani yoziladi.
 */
const props = defineProps<{ stats: ExamBlockGroupStats[]; blocks?: ExamResultBlockHeader[] }>()
const { t } = useI18n()

const sections = computed(() =>
  props.stats.map((s) => {
    const maxes = new Set(
      s.groups.map((g) => g.averageMax).filter((x): x is number => x !== null && x > 0),
    )
    const head = props.blocks?.find((b) => b.id === s.blockId)
    return {
      ...s,
      title: head ? head.title || head.subjectName || '' : '',
      unequal: maxes.size > 1,
    }
  }),
)
const num = (x: number | null) => (x === null ? '—' : String(x))
const pct = (x: number | null) => (x === null ? 0 : Math.max(0, Math.min(100, x)))
</script>

<template>
  <section
    v-for="s in sections"
    :key="s.blockId"
    class="card mb-3 overflow-hidden"
    data-testid="group-stats"
  >
    <h2 class="border-b border-border px-3 py-2.5 text-sm font-semibold text-fg">
      {{ t('examResults.groupStats.title') }}<template v-if="s.title"> · {{ s.title }}</template>
    </h2>
    <div class="overflow-x-auto">
      <table class="w-full min-w-[560px] text-left text-sm">
        <thead class="text-xs text-fg-muted">
          <tr class="border-b border-border">
            <th class="px-3 py-2 font-medium">{{ t('examResults.groupStats.group') }}</th>
            <th class="px-3 py-2 font-medium">{{ t('examResults.groupStats.teacher') }}</th>
            <th class="px-3 py-2 font-medium">{{ t('examResults.groupStats.students') }}</th>
            <th class="px-3 py-2 font-medium">{{ t('examResults.groupStats.avgScore') }}</th>
            <th class="px-3 py-2 font-medium">{{ t('examResults.groupStats.avgPercent') }}</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-border">
          <tr v-for="g in s.groups" :key="g.groupId" :data-testid="`group-stat-${g.groupId}`">
            <td class="px-3 py-2 font-medium text-fg">{{ g.name }}</td>
            <td class="px-3 py-2 text-fg-muted">{{ g.teacherName ?? '—' }}</td>
            <td class="px-3 py-2" data-testid="gs-students">
              {{ g.submitted }}<span class="text-fg-muted">/{{ g.participants }}</span>
            </td>
            <td class="px-3 py-2" data-testid="gs-score">
              {{ num(g.averageEarned)
              }}<template v-if="g.averageMax !== null"> / {{ g.averageMax }}</template>
            </td>
            <td class="px-3 py-2" data-testid="gs-percent">
              <div class="flex items-center gap-2">
                <span class="w-12 shrink-0 tabular-nums">
                  {{ g.averagePercent === null ? '—' : `${g.averagePercent}%` }}
                </span>
                <div
                  class="h-2 min-w-[60px] flex-1 overflow-hidden rounded-full bg-surface-muted"
                  role="progressbar"
                  aria-valuemin="0"
                  aria-valuemax="100"
                  :aria-valuenow="pct(g.averagePercent)"
                  :aria-label="g.name"
                >
                  <div
                    class="h-full rounded-full bg-primary-600"
                    :style="{ width: `${pct(g.averagePercent)}%` }"
                  />
                </div>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p
      v-if="s.unequal"
      class="m-3 flex items-start gap-2 rounded-lg bg-warning-soft p-2.5 text-xs text-warning"
      data-testid="group-stats-unequal"
    >
      <Info class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{{ t('examResults.groupStats.unequal') }}</span>
    </p>
  </section>
</template>
