<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import Icon from '@/components/Icon.vue'
import StateBox from '@/components/StateBox.vue'
import { addMonths, monthOf, todayTashkent } from '@/lib/dates'
import { useChildLoad } from '@/lib/load'
import type { GradesOverview } from '@/lib/types'
import { fmtAvg, gradeClass, periodLabel } from '@/lib/ui'

const { t } = useI18n()
const period = ref('')
const { data, loading, error, hidden, reload } = useChildLoad<GradesOverview>(
  (id) =>
    `/parent/children/${id}/grades${period.value ? `?period=${encodeURIComponent(period.value)}` : ''}`,
  { section: 'grades', deps: () => period.value },
)

const options = computed(() => {
  const keys = (data.value?.options ?? []).map((o) => o.key)
  if (!keys.some((k) => k.startsWith('month:'))) {
    const cur = monthOf(todayTashkent())
    keys.push(`month:${addMonths(cur, -1)}`, `month:${cur}`)
  }
  return keys
})
const active = computed(() => data.value?.period.key ?? period.value)
</script>

<template>
  <div class="space-y-4">
    <div
      class="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1"
      role="group"
      :aria-label="t('grades.period')"
    >
      <button
        v-for="k in options"
        :key="k"
        type="button"
        class="chip"
        :class="{ 'chip-on': active === k }"
        :aria-pressed="active === k"
        @click="period = k"
      >
        {{ periodLabel(k, t) }}
      </button>
    </div>

    <StateBox :loading="loading && !data" :error="error" :hidden="hidden" @retry="reload">
      <template v-if="data">
        <div class="card flex items-center justify-between">
          <div>
            <p class="text-sm text-fg-soft">{{ t('grades.average') }}</p>
            <p class="text-4xl font-extrabold">{{ fmtAvg(data.average) }}</p>
          </div>
          <p class="text-sm text-fg-soft">{{ t('grades.count', { n: data.count }) }}</p>
        </div>
        <p v-if="!data.subjects.length" class="card py-8 text-center text-fg-soft">
          {{ t('grades.empty') }}
        </p>
        <ul v-else class="card divide-y divide-line p-0">
          <li v-for="s in data.subjects" :key="s.subjectId">
            <RouterLink :to="`/grades/${s.subjectId}?period=${active}`" class="row">
              <span
                class="flex h-11 min-w-11 items-center justify-center rounded-xl px-2 text-lg font-bold"
                :class="gradeClass(s.average)"
                >{{ fmtAvg(s.average) }}</span
              >
              <span class="min-w-0 flex-1">
                <span class="block truncate font-semibold">{{ s.name }}</span>
                <span class="block text-sm text-fg-soft">{{
                  t('grades.count', { n: s.count })
                }}</span>
              </span>
              <Icon name="chevron" class="text-fg-soft" />
            </RouterLink>
          </li>
        </ul>
      </template>
    </StateBox>
  </div>
</template>
