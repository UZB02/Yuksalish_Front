<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import PageHead from '@/components/PageHead.vue'
import ScoreRing from '@/components/ScoreRing.vue'
import StateBox from '@/components/StateBox.vue'
import TopicBar from '@/components/TopicBar.vue'
import { weekdayDayMonth } from '@/lib/dates'
import { useChildLoad } from '@/lib/load'
import type { Exam } from '@/lib/types'
import { examPill, fmtDuration, fmtPercent } from '@/lib/ui'

const { t } = useI18n()
const route = useRoute()
const { data, loading, error, hidden, reload } = useChildLoad<Exam>(
  (id) => `/parent/children/${id}/exams/${encodeURIComponent(String(route.params.attemptId))}`,
  { section: 'exams' },
)
</script>

<template>
  <div class="space-y-4">
    <PageHead :title="t('exams.result')" back />

    <StateBox :loading="loading && !data" :error="error" :hidden="hidden" @retry="reload">
      <div v-if="data" class="space-y-4">
        <section class="hero space-y-3">
          <div>
            <h2 class="text-lg font-bold leading-tight [overflow-wrap:anywhere]">
              {{ data.title }}
            </h2>
            <p class="hero-sub text-sm">{{ weekdayDayMonth(data.date, t) }}</p>
          </div>

          <template v-if="data.resultStatus === 'available'">
            <div class="flex items-center gap-3">
              <div class="min-w-0 flex-1">
                <p class="hero-sub text-sm">{{ t('exams.score') }}</p>
                <p class="text-5xl font-extrabold leading-tight">
                  {{ data.earned
                  }}<span class="hero-sub text-base font-medium"> /{{ data.max }}</span>
                </p>
                <span
                  v-if="data.passed != null"
                  class="inline-block rounded-full bg-brand-soft px-2 py-0.5 text-xs font-semibold text-brand"
                  >{{ data.passed ? t('exams.passed') : t('exams.failed') }}</span
                >
              </div>
              <ScoreRing v-if="data.percent != null" :percent="data.percent" :size="88">
                <template v-if="data.questions">
                  <span class="block text-lg font-bold"
                    >{{ data.correct }}/{{ data.questions }}</span
                  >
                  <span class="hero-sub block text-xs">{{ t('exams.correctShort') }}</span>
                </template>
                <span v-else class="text-lg font-bold">{{ fmtPercent(data.percent) }}</span>
              </ScoreRing>
            </div>
            <dl v-if="data.questions !== undefined" class="grid grid-cols-3 gap-2">
              <div class="hero-in px-3 py-2">
                <dt class="hero-sub text-xs">{{ t('exams.correct') }}</dt>
                <dd class="text-xl font-bold">{{ data.correct }}</dd>
              </div>
              <div class="hero-in px-3 py-2">
                <dt class="hero-sub text-xs">{{ t('exams.wrong') }}</dt>
                <dd class="text-xl font-bold">{{ data.wrong }}</dd>
              </div>
              <div class="hero-in px-3 py-2">
                <dt class="hero-sub text-xs">{{ t('exams.time') }}</dt>
                <dd class="text-xl font-bold">{{ fmtDuration(data.spentSeconds) }}</dd>
              </div>
            </dl>
          </template>
          <span
            v-else-if="examPill(data)"
            class="inline-block rounded-full bg-brand-soft px-2 py-0.5 text-xs font-semibold text-brand"
            >{{ t(examPill(data)!.key) }}</span
          >
        </section>

        <section v-if="data.topics?.length" class="card" data-testid="exam-topics">
          <h2 class="font-bold">{{ t('exams.topics.title') }}</h2>
          <p class="text-xs text-fg-soft">{{ t('exams.topics.hint') }}</p>
          <ul class="mt-3 space-y-3">
            <li v-for="topic in data.topics" :key="topic.name">
              <TopicBar v-bind="topic" flag />
            </li>
          </ul>
        </section>

        <p v-if="data.essayPending" class="rounded-2xl bg-warn/15 px-4 py-3 text-sm text-warn">
          {{ t('exams.essayPending') }}
        </p>
        <p v-if="data.resultStatus !== 'available'" class="card py-6 text-center text-fg-soft">
          {{ t(`exams.hint.${data.resultStatus}`) }}
        </p>
      </div>
    </StateBox>
  </div>
</template>
