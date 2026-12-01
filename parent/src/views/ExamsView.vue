<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import Icon from '@/components/Icon.vue'
import StateBox from '@/components/StateBox.vue'
import { dayMonth } from '@/lib/dates'
import { useChildLoad } from '@/lib/load'
import type { Exam } from '@/lib/types'
import { fmtPercent } from '@/lib/ui'

const { t } = useI18n()
const { data, loading, error, hidden, reload } = useChildLoad<{ items: Exam[] }>(
  (id) => `/parent/children/${id}/exams`,
  { section: 'exams' },
)
</script>

<template>
  <StateBox
    :loading="loading && !data"
    :error="error"
    :hidden="hidden"
    :empty="!!data && !data.items.length"
    :empty-text="t('exams.empty')"
    @retry="reload"
  >
    <ul v-if="data" class="card divide-y divide-line p-0">
      <li v-for="e in data.items" :key="e.attemptId">
        <RouterLink :to="`/exams/${e.attemptId}`" class="row">
          <span class="min-w-0 flex-1">
            <span class="block truncate font-semibold">{{ e.title }}</span>
            <span class="block text-sm text-fg-soft">{{ dayMonth(e.date, t) }}</span>
          </span>
          <span
            v-if="e.resultStatus === 'available'"
            class="text-xl font-extrabold"
            :class="e.passed === false ? 'text-bad' : 'text-ok'"
            >{{ fmtPercent(e.percent) }}</span
          >
          <span v-else class="text-sm text-fg-soft">{{ t(`exams.status.${e.resultStatus}`) }}</span>
          <Icon name="chevron" class="text-fg-soft" />
        </RouterLink>
      </li>
    </ul>
  </StateBox>
</template>
