<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ArrowLeft } from 'lucide-vue-next'
import { toApiError, type ApiError } from '@/api/errors'
import { parentSurveysApi } from '@/api/parentSurveys.api'
import type { Survey, SurveyQuestionResult, SurveyResults } from '@/api/types'
import BaseButton from '@/components/ui/BaseButton.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { errorMessage } from '@/utils/errors'
import { fmtDecimal, surveyAudienceLabel, surveyPeriod } from '@/utils/surveys'

const props = defineProps<{ survey: Survey; busy?: boolean }>()
const emit = defineEmits<{ back: []; remind: []; close: []; excel: [] }>()
const { t } = useI18n()

const TEXT_PREVIEW = 3
const data = ref<SurveyResults | null>(null)
const loading = ref(true)
const error = ref<ApiError | null>(null)
const expanded = ref<Record<string, boolean>>({})

async function load() {
  loading.value = true
  error.value = null
  try {
    data.value = await parentSurveysApi.results(props.survey.id)
  } catch (e) {
    data.value = null
    error.value = toApiError(e)
  } finally {
    loading.value = false
  }
}
onMounted(load)
watch(() => props.survey.status, load)

const meta = computed(() =>
  [
    props.survey.anonymous ? t('parents.surveys.anonymous') : '',
    surveyAudienceLabel(props.survey, t),
    surveyPeriod(props.survey),
    t(`parents.surveys.status.${props.survey.status}`),
  ]
    .filter(Boolean)
    .join(' · '),
)

const kpis = computed(() => {
  const d = data.value
  if (!d) return []
  const scales = d.questions.filter((q) => q.type === 'scale5' && q.average != null)
  const answered = scales.reduce((s, q) => s + q.answered, 0)
  const average = answered
    ? fmtDecimal(scales.reduce((s, q) => s + q.average! * q.answered, 0) / answered)
    : '-'
  return [
    { key: 'responses', label: t('parents.surveys.results.responses'), value: String(d.total) },
    {
      key: 'coverage',
      label: t('parents.surveys.results.coverage', { n: d.eligible }),
      value: d.eligible ? `${Math.round((d.total / d.eligible) * 100)}%` : '-',
    },
    { key: 'average', label: t('parents.surveys.results.average'), value: average },
    {
      key: 'texts',
      label: t('parents.surveys.results.texts'),
      value: String(d.questions.reduce((s, q) => s + (q.texts?.length ?? 0), 0)),
    },
  ]
})

interface Bar {
  label: string
  count: number
  percent: number
}
const bars = (q: SurveyQuestionResult): Bar[] =>
  q.options ??
  q.distribution?.map((x) => ({ label: String(x.value), count: x.count, percent: x.percent })) ??
  []

const shownTexts = (q: SurveyQuestionResult) =>
  expanded.value[q.id] ? (q.texts ?? []) : (q.texts ?? []).slice(0, TEXT_PREVIEW)

/** Sinf kesimi: bitta savol bo'yicha qatorlar */
function classRows(q: SurveyQuestionResult) {
  return (data.value?.classes ?? []).map((c) => {
    const own = c.hidden ? undefined : c.questions.find((x) => x.id === q.id)
    return {
      id: c.classId,
      name: c.name ?? '-',
      hidden: c.hidden,
      count: c.hidden ? 0 : c.count,
      value: own
        ? own.average != null
          ? fmtDecimal(own.average)
          : (own.options ?? []).map((o) => `${o.label}: ${Math.round(o.percent)}%`).join(', ') ||
            '-'
        : '-',
    }
  })
}
</script>

<template>
  <section :aria-label="survey.title" data-testid="survey-results">
    <BaseButton variant="secondary" class="mb-3" data-testid="results-back" @click="emit('back')">
      <ArrowLeft class="h-4 w-4" aria-hidden="true" /> {{ t('parents.surveys.results.back') }}
    </BaseButton>
    <div class="mb-3 flex flex-wrap items-start justify-between gap-3">
      <div class="min-w-0">
        <h2 class="text-xl font-semibold text-fg [overflow-wrap:anywhere]">{{ survey.title }}</h2>
        <p class="text-xs text-fg-muted" data-testid="results-meta">{{ meta }}</p>
      </div>
      <div class="flex flex-wrap gap-2">
        <BaseButton
          v-if="survey.status === 'open' && survey.accepting && !survey.reminderSentAt"
          variant="secondary"
          :disabled="busy"
          data-testid="results-remind"
          @click="emit('remind')"
        >
          {{ t('parents.surveys.actions.remind') }}
        </BaseButton>
        <BaseButton variant="secondary" data-testid="results-excel" @click="emit('excel')">
          {{ t('parents.surveys.actions.excel') }}
        </BaseButton>
        <BaseButton
          v-if="survey.status === 'open'"
          variant="secondary"
          :disabled="busy"
          data-testid="results-close"
          @click="emit('close')"
        >
          {{ t('parents.surveys.actions.close') }}
        </BaseButton>
      </div>
    </div>

    <div v-if="loading" class="space-y-3" :aria-busy="true">
      <Skeleton v-for="i in 3" :key="i" class="h-24 w-full" />
    </div>
    <EmptyState
      v-else-if="error || !data"
      :title="t('parents.surveys.results.loadFailed')"
      :description="errorMessage(error, t)"
    >
      <BaseButton variant="secondary" @click="load">{{ t('common.retry') }}</BaseButton>
    </EmptyState>
    <template v-else>
      <div class="mb-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div v-for="k in kpis" :key="k.key" class="card p-3" :data-testid="`result-kpi-${k.key}`">
          <div class="text-2xl font-semibold text-fg">{{ k.value }}</div>
          <div class="text-xs text-fg-muted">{{ k.label }}</div>
        </div>
      </div>
      <p v-if="!data.total" class="card mb-3 p-4 text-sm text-fg-muted">
        {{ t('parents.surveys.results.empty') }}
      </p>

      <div
        v-for="(q, i) in data.questions"
        :key="q.id"
        class="card mb-3 p-4"
        data-testid="result-question"
      >
        <h3 class="mb-3 text-sm font-semibold text-fg [overflow-wrap:anywhere]">
          {{ i + 1 }}. {{ q.text }}
          <template v-if="q.type === 'scale5' && q.average != null">
            · {{ t('parents.surveys.results.averageOf', { value: fmtDecimal(q.average) }) }}
          </template>
          <template v-if="q.type === 'text'">
            · {{ t('parents.surveys.results.textCount', { n: q.texts?.length ?? 0 }) }}
          </template>
        </h3>

        <template v-if="q.type === 'text'">
          <p v-if="!q.texts?.length" class="text-sm text-fg-muted">
            {{ t('parents.surveys.results.noTexts') }}
          </p>
          <ul v-else class="space-y-2">
            <li
              v-for="(x, j) in shownTexts(q)"
              :key="j"
              class="whitespace-pre-line border-l-4 border-border py-0.5 pl-3 text-sm text-fg [overflow-wrap:anywhere]"
              data-testid="result-text"
            >
              {{ x.text }}
              <span v-if="x.author" class="block text-xs text-fg-muted">{{ x.author }}</span>
            </li>
          </ul>
          <button
            v-if="(q.texts?.length ?? 0) > TEXT_PREVIEW"
            type="button"
            class="mt-2 text-sm font-medium text-primary-600 hover:underline"
            :aria-expanded="!!expanded[q.id]"
            data-testid="result-show-all"
            @click="expanded = { ...expanded, [q.id]: !expanded[q.id] }"
          >
            {{
              expanded[q.id]
                ? t('parents.surveys.results.showLess')
                : t('parents.surveys.results.showAll', { n: q.texts?.length })
            }}
          </button>
        </template>

        <template v-else>
          <ul class="space-y-2">
            <li
              v-for="b in bars(q)"
              :key="b.label"
              class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-sm sm:grid-cols-[10rem_1fr_6rem]"
              data-testid="result-bar"
            >
              <span class="text-fg [overflow-wrap:anywhere]">{{ b.label }}</span>
              <span
                class="order-last col-span-2 h-2.5 overflow-hidden rounded-full bg-surface-muted sm:order-none sm:col-span-1"
                aria-hidden="true"
              >
                <span
                  class="block h-full rounded-full bg-primary-600"
                  :style="{ width: `${b.percent}%` }"
                />
              </span>
              <span class="text-right text-xs tabular-nums text-fg-muted"
                >{{ b.count }} · {{ Math.round(b.percent) }}%</span
              >
            </li>
          </ul>
          <component
            :is="q.type === 'scale5' ? 'div' : 'details'"
            v-if="data.classes.length"
            class="mt-3"
          >
            <summary
              v-if="q.type !== 'scale5'"
              class="cursor-pointer text-sm font-medium text-primary-600"
            >
              {{ t('parents.surveys.results.byClass') }}
            </summary>
            <div class="overflow-x-auto">
              <table class="mt-1 w-full text-left text-sm">
                <caption class="sr-only">
                  {{
                    t('parents.surveys.results.byClass')
                  }}:
                  {{
                    q.text
                  }}
                </caption>
                <thead class="text-xs text-fg-muted">
                  <tr class="border-b border-border">
                    <th scope="col" class="py-1.5 pr-3">
                      {{ t('parents.surveys.results.class') }}
                    </th>
                    <th scope="col" class="py-1.5 pr-3">
                      {{ t('parents.surveys.results.count') }}
                    </th>
                    <th scope="col" class="py-1.5">
                      {{ q.type === 'scale5' ? t('parents.surveys.results.avg') : '' }}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="r in classRows(q)"
                    :key="r.id"
                    class="border-b border-border text-fg"
                    data-testid="result-class-row"
                  >
                    <td class="py-1.5 pr-3">{{ r.name }}</td>
                    <td v-if="r.hidden" colspan="2" class="py-1.5 text-xs text-fg-muted">
                      {{ t('parents.surveys.results.hidden', { n: data.minClassResponses }) }}
                    </td>
                    <template v-else>
                      <td class="py-1.5 pr-3">{{ r.count }}</td>
                      <td class="py-1.5">{{ r.value }}</td>
                    </template>
                  </tr>
                </tbody>
              </table>
            </div>
          </component>
        </template>
      </div>
    </template>
  </section>
</template>
