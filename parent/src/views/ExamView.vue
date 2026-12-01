<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import StateBox from '@/components/StateBox.vue'
import { weekdayDayMonth } from '@/lib/dates'
import { useChildLoad } from '@/lib/load'
import type { Exam } from '@/lib/types'
import { fmtDuration, fmtPercent } from '@/lib/ui'

const { t } = useI18n()
const route = useRoute()
const { data, loading, error, hidden, reload } = useChildLoad<Exam>(
  (id) => `/parent/children/${id}/exams/${encodeURIComponent(String(route.params.attemptId))}`,
  { section: 'exams' },
)
</script>

<template>
  <StateBox :loading="loading && !data" :error="error" :hidden="hidden" @retry="reload">
    <div v-if="data" class="space-y-4">
      <div class="card">
        <h2 class="text-xl font-bold">{{ data.title }}</h2>
        <p class="text-sm text-fg-soft">{{ weekdayDayMonth(data.date, t) }}</p>
      </div>
      <div v-if="data.resultStatus === 'available'" class="card space-y-3">
        <div class="flex items-end justify-between">
          <div>
            <p class="text-sm text-fg-soft">{{ t('exams.score') }}</p>
            <p class="text-4xl font-extrabold">
              {{ data.earned
              }}<span class="text-lg font-medium text-fg-soft"> / {{ data.max }}</span>
            </p>
          </div>
          <p
            class="text-3xl font-extrabold"
            :class="data.passed === false ? 'text-bad' : 'text-ok'"
          >
            {{ fmtPercent(data.percent) }}
          </p>
        </div>
        <p
          v-if="data.passed !== null && data.passed !== undefined"
          class="font-semibold"
          :class="data.passed ? 'text-ok' : 'text-bad'"
        >
          {{ data.passed ? t('exams.passed') : t('exams.failed') }}
        </p>
        <p v-if="data.essayPending" class="rounded-xl bg-warn/15 px-3 py-2 text-sm text-warn">
          {{ t('exams.essayPending') }}
        </p>
        <dl v-if="data.questions !== undefined" class="grid grid-cols-3 gap-2 text-center">
          <div>
            <dd class="text-xl font-bold text-ok">{{ data.correct }}</dd>
            <dt class="text-xs text-fg-soft">{{ t('exams.correct') }}</dt>
          </div>
          <div>
            <dd class="text-xl font-bold text-bad">{{ data.wrong }}</dd>
            <dt class="text-xs text-fg-soft">{{ t('exams.wrong') }}</dt>
          </div>
          <div>
            <dd class="text-xl font-bold">{{ fmtDuration(data.spentSeconds) }}</dd>
            <dt class="text-xs text-fg-soft">{{ t('exams.time') }}</dt>
          </div>
        </dl>
      </div>
      <p v-else class="card py-8 text-center text-fg-soft">
        {{ t(`exams.hint.${data.resultStatus}`) }}
      </p>
    </div>
  </StateBox>
</template>
