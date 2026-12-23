<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import Icon from '@/components/Icon.vue'
import PageHead from '@/components/PageHead.vue'
import ScoreRing from '@/components/ScoreRing.vue'
import StateBox from '@/components/StateBox.vue'
import WeakTopics from '@/components/WeakTopics.vue'
import { dayMonth } from '@/lib/dates'
import { useChildLoad } from '@/lib/load'
import type { Exam } from '@/lib/types'
import { examPill, fmtPercent } from '@/lib/ui'
import { kids } from '@/stores/children'

const { t } = useI18n()
const { data, loading, error, hidden, reload } = useChildLoad<{ items: Exam[] }>(
  (id) => `/parent/children/${id}/exams`,
  { section: 'exams' },
)

type Filter = 'all' | 'passed' | 'failed'
const filter = ref<Filter>('all')
const FILTERS: Filter[] = ['all', 'passed', 'failed']

const items = computed(() => data.value?.items ?? [])
// Hero: natijasi e'lon qilingan eng so'nggi imtihon
const last = computed(() => items.value.find((e) => e.resultStatus === 'available'))
const shown = computed(() =>
  items.value.filter((e) =>
    filter.value === 'all'
      ? true
      : filter.value === 'passed'
        ? e.passed === true
        : e.passed === false,
  ),
)
const hasVerdict = computed(() => items.value.some((e) => e.passed != null))
</script>

<template>
  <div class="space-y-4">
    <PageHead :title="t('menu.exams')" back />

    <StateBox
      :loading="loading && !data"
      :error="error"
      :hidden="hidden"
      :empty="!!data && !items.length"
      :empty-text="t('exams.empty')"
      @retry="reload"
    >
      <div v-if="data" class="space-y-4">
        <RouterLink
          v-if="last"
          :to="`/exams/${last.attemptId}`"
          class="hero flex items-center gap-3"
          data-testid="exams-last"
        >
          <div class="min-w-0 flex-1">
            <p class="hero-sub truncate text-sm">{{ t('exams.last') }} · {{ last.title }}</p>
            <p class="text-5xl font-extrabold leading-tight">
              {{ last.earned ?? fmtPercent(last.percent)
              }}<span v-if="last.max != null" class="hero-sub text-base font-medium">
                /{{ last.max }}</span
              >
            </p>
            <span
              class="inline-block rounded-full bg-brand-soft px-2 py-0.5 text-xs font-semibold text-brand"
            >
              <template v-if="last.passed != null"
                >{{ last.passed ? t('exams.passed') : t('exams.failed') }} ·
              </template>
              {{ dayMonth(last.date, t) }}
            </span>
          </div>
          <ScoreRing v-if="last.percent != null" :percent="last.percent" :size="84">
            <span class="text-lg font-bold">{{ fmtPercent(last.percent) }}</span>
          </ScoreRing>
        </RouterLink>

        <!-- :key — farzand almashganda fan tanlovi va ma'lumot noldan -->
        <WeakTopics v-if="kids.currentId" :key="kids.currentId" :link-id="kids.currentId" />

        <div v-if="hasVerdict" class="flex gap-2" role="group" :aria-label="t('exams.filter')">
          <button
            v-for="f in FILTERS"
            :key="f"
            type="button"
            class="chip"
            :class="{ 'border-brand bg-brand text-brand-fg': filter === f }"
            :aria-pressed="filter === f"
            @click="filter = f"
          >
            {{ t(`exams.f.${f}`) }}
          </button>
        </div>

        <p v-if="!shown.length" class="card py-8 text-center text-fg-soft">
          {{ t('exams.emptyFilter') }}
        </p>
        <ul v-else class="card divide-y divide-line px-1 py-1">
          <li v-for="e in shown" :key="e.attemptId">
            <RouterLink :to="`/exams/${e.attemptId}`" class="row py-3">
              <span class="min-w-0 flex-1">
                <span class="block truncate font-semibold">{{ e.title }}</span>
                <span class="block text-sm text-fg-soft">{{ dayMonth(e.date, t) }}</span>
                <span
                  v-if="examPill(e)"
                  class="mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-semibold"
                  :class="examPill(e)!.cls"
                  >{{ t(examPill(e)!.key) }}</span
                >
              </span>
              <span class="shrink-0 text-right">
                <template v-if="e.resultStatus === 'available'">
                  <span
                    class="block text-2xl font-extrabold leading-none"
                    :class="e.passed === false ? 'text-bad' : 'text-fg'"
                    >{{ e.earned ?? fmtPercent(e.percent) }}</span
                  >
                  <span v-if="e.earned != null" class="block text-xs text-fg-soft">{{
                    t('exams.ball')
                  }}</span>
                </template>
                <span v-else class="block text-2xl font-extrabold leading-none text-fg-soft"
                  >—</span
                >
              </span>
              <Icon name="chevron" class="text-fg-soft" />
            </RouterLink>
          </li>
        </ul>
      </div>
    </StateBox>
  </div>
</template>
