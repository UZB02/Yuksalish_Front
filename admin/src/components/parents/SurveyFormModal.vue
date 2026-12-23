<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ArrowDown, ArrowUp, Plus, Trash2, X } from 'lucide-vue-next'
import { toApiError } from '@/api/errors'
import { parentSurveysApi } from '@/api/parentSurveys.api'
import type {
  AnnouncementAudiencePayload,
  Survey,
  SurveyPayload,
  SurveyQuestionType,
  SurveyUpdatePayload,
} from '@/api/types'
import SurveyAudiencePicker from '@/components/parents/SurveyAudiencePicker.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseInput from '@/components/ui/BaseInput.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import BaseSwitch from '@/components/ui/BaseSwitch.vue'
import { useToast } from '@/composables/useToast'
import { expiresAtFromDate } from '@/utils/announcements'
import {
  SURVEY_DESCRIPTION_MAX,
  SURVEY_OPTIONS_MAX,
  SURVEY_OPTION_MAX,
  SURVEY_QUESTIONS_MAX,
  SURVEY_QUESTION_MAX,
  SURVEY_TITLE_MAX,
  surveyErrorMessage,
  tashkentDay,
} from '@/utils/surveys'

/** Yangi so'rovnoma (`survey` yo'q) yoki tahrirlash */
const props = defineProps<{ open: boolean; survey?: Survey | null }>()
const emit = defineEmits<{ close: []; saved: [] }>()

const { t } = useI18n()
const toast = useToast()

interface QuestionDraft {
  key: number
  id?: string
  type: SurveyQuestionType
  text: string
  options: string[]
  required: boolean
}
let nextKey = 0
const blank = (): QuestionDraft => ({
  key: ++nextKey,
  type: 'single',
  text: '',
  options: ['', ''],
  required: true,
})
const isChoice = (type: SurveyQuestionType) => type === 'single' || type === 'multi'

const title = ref('')
const description = ref('')
const anonymous = ref(false)
const perChild = ref(false)
const closesDate = ref('')
const questions = ref<QuestionDraft[]>([])
const audience = ref<AnnouncementAudiencePayload | null>(null)
const errors = ref<Record<string, string>>({})
const submitError = ref('')
const submitting = ref(false)

const editing = computed(() => !!props.survey)
const isOpen = computed(() => props.survey?.status === 'open')
/** Javob kelgan: faqat muddat */
const onlyDeadline = computed(() => isOpen.value && (props.survey?.responseCount ?? 0) > 0)
const audienceLocked = computed(() => isOpen.value)

const initialAudience = computed(() => {
  const a = props.survey?.audience
  return a
    ? { type: a.type, classIds: a.classes.map((c) => c.id), studentIds: a.studentIds }
    : undefined
})

watch(
  () => props.open,
  (open) => {
    if (!open) return
    const s = props.survey
    title.value = s?.title ?? ''
    description.value = s?.description ?? ''
    anonymous.value = s?.anonymous ?? false
    perChild.value = s?.perChild ?? false
    closesDate.value = tashkentDay(s?.closesAt)
    questions.value = s
      ? s.questions.map((q) => ({
          key: ++nextKey,
          id: q.id,
          type: q.type,
          text: q.text,
          options: isChoice(q.type) ? [...q.options] : ['', ''],
          required: q.required,
        }))
      : [blank()]
    audience.value = null
    errors.value = {}
    submitError.value = ''
  },
  { immediate: true },
)

const typeOptions = computed(() =>
  (['single', 'multi', 'scale5', 'text'] as const).map((v) => ({
    value: v,
    label: t(`parents.surveys.form.types.${v}`),
  })),
)

function addQuestion() {
  if (questions.value.length < SURVEY_QUESTIONS_MAX) questions.value.push(blank())
}
function removeQuestion(i: number) {
  questions.value.splice(i, 1)
  errors.value = {}
}
function move(i: number, d: -1 | 1) {
  const list = questions.value
  const j = i + d
  if (j < 0 || j >= list.length) return
  ;[list[i], list[j]] = [list[j]!, list[i]!]
  errors.value = {}
}

const todayIso = computed(() => tashkentDay(new Date().toISOString()))
const closesChanged = computed(() => closesDate.value !== tashkentDay(props.survey?.closesAt))

function validate(): boolean {
  const e: Record<string, string> = {}
  const err = (k: string) => t(`parents.surveys.form.errors.${k}`)
  if (!onlyDeadline.value) {
    if (!title.value.trim()) e.title = err('title')
    if (!audienceLocked.value && !audience.value) e.audience = err('audience')
    if (!questions.value.length || questions.value.length > SURVEY_QUESTIONS_MAX) {
      e.questions = err('count')
    }
    questions.value.forEach((q, i) => {
      if (!q.text.trim()) e[`text${i}`] = err('text')
      if (!isChoice(q.type)) return
      const opts = q.options.map((o) => o.trim()).filter(Boolean)
      if (opts.length < 2) e[`options${i}`] = err('options')
      else if (new Set(opts).size !== opts.length) e[`options${i}`] = err('duplicate')
    })
  }
  if (closesChanged.value && closesDate.value && closesDate.value < todayIso.value) {
    e.closesAt = err('closesPast')
  }
  errors.value = e
  return !Object.keys(e).length
}

const questionPayload = () =>
  questions.value.map((q) => ({
    ...(q.id ? { id: q.id } : {}),
    type: q.type,
    text: q.text.trim(),
    options: isChoice(q.type) ? q.options.map((o) => o.trim()).filter(Boolean) : [],
    required: q.required,
  }))

/** Tahrirda faqat ruxsat etilgan maydonlar; o'zgarmagan muddat yuborilmaydi */
function updatePayload(): SurveyUpdatePayload {
  const deadline = closesChanged.value ? { closesAt: expiresAtFromDate(closesDate.value) } : {}
  if (onlyDeadline.value) return deadline
  const base = {
    title: title.value.trim(),
    description: description.value.trim(),
    questions: questionPayload(),
    ...deadline,
  }
  return audienceLocked.value
    ? base
    : { ...base, audience: audience.value!, perChild: perChild.value }
}

function createPayload(): SurveyPayload {
  return {
    title: title.value.trim(),
    description: description.value.trim(),
    audience: audience.value!,
    anonymous: anonymous.value,
    perChild: perChild.value,
    questions: questionPayload(),
    closesAt: expiresAtFromDate(closesDate.value),
  }
}

async function submit() {
  if (submitting.value) return
  submitError.value = ''
  if (!validate()) return
  submitting.value = true
  try {
    if (props.survey) {
      const payload = updatePayload()
      if (Object.keys(payload).length) await parentSurveysApi.update(props.survey.id, payload)
      toast.success(t('parents.surveys.toast.saved'))
    } else {
      await parentSurveysApi.create(createPayload())
      toast.success(t('parents.surveys.toast.created'))
    }
    emit('saved')
  } catch (e) {
    submitError.value = surveyErrorMessage(toApiError(e), t)
  } finally {
    submitting.value = false
  }
}

const areaClass =
  'block w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-fg focus:border-primary-500 disabled:cursor-not-allowed disabled:opacity-70'
const iconBtn =
  'rounded-lg p-2 text-fg-muted hover:bg-surface-muted hover:text-fg disabled:cursor-not-allowed disabled:opacity-40'
</script>

<template>
  <BaseModal
    :open="open"
    :title="t(editing ? 'parents.surveys.form.editTitle' : 'parents.surveys.form.createTitle')"
    size="lg"
    persistent
    @close="emit('close')"
  >
    <form class="space-y-4" novalidate data-testid="survey-form" @submit.prevent="submit">
      <p
        v-if="onlyDeadline || audienceLocked"
        class="rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning"
        data-testid="survey-locked"
      >
        {{
          t(
            onlyDeadline
              ? 'parents.surveys.form.lockedResponses'
              : 'parents.surveys.form.lockedOpen',
          )
        }}
      </p>

      <BaseInput
        v-model="title"
        :label="t('parents.surveys.form.subject')"
        :maxlength="SURVEY_TITLE_MAX"
        :error="errors.title"
        :hint="`${title.length} / ${SURVEY_TITLE_MAX}`"
        :disabled="onlyDeadline"
        data-testid="survey-title"
      />
      <div>
        <label for="survey-description" class="mb-1.5 block text-sm font-medium text-fg">
          {{ t('parents.surveys.form.description') }}
        </label>
        <textarea
          id="survey-description"
          v-model="description"
          rows="2"
          :maxlength="SURVEY_DESCRIPTION_MAX"
          :disabled="onlyDeadline"
          :class="areaClass"
        />
      </div>

      <SurveyAudiencePicker
        v-if="!audienceLocked"
        full-scope
        :initial="initialAudience"
        :error="errors.audience"
        @update:model-value="audience = $event"
      />

      <div class="space-y-3">
        <div>
          <BaseSwitch
            v-model="anonymous"
            :label="t('parents.surveys.form.anonymous')"
            :disabled="editing"
            data-testid="survey-anonymous"
          />
          <p class="mt-1 text-xs text-fg-muted">{{ t('parents.surveys.form.anonymousHint') }}</p>
        </div>
        <div>
          <BaseSwitch
            v-model="perChild"
            :label="t('parents.surveys.form.perChild')"
            :disabled="audienceLocked"
            data-testid="survey-per-child"
          />
          <p class="mt-1 text-xs text-fg-muted">{{ t('parents.surveys.form.perChildHint') }}</p>
        </div>
      </div>

      <BaseInput
        v-model="closesDate"
        type="date"
        :min="todayIso"
        :label="t('parents.surveys.form.closesAt')"
        :hint="t('parents.surveys.form.closesAtHint')"
        :error="errors.closesAt"
        data-testid="survey-closes"
      />

      <fieldset class="min-w-0 space-y-3" :disabled="onlyDeadline">
        <legend class="mb-2 text-sm font-semibold text-fg">
          {{ t('parents.surveys.form.questions') }} ({{ questions.length }} /
          {{ SURVEY_QUESTIONS_MAX }})
        </legend>
        <p v-if="errors.questions" class="text-xs text-danger" role="alert">
          {{ errors.questions }}
        </p>
        <div
          v-for="(q, i) in questions"
          :key="q.key"
          class="space-y-2 rounded-lg border border-border p-3"
          role="group"
          :aria-label="t('parents.surveys.form.question', { n: i + 1 })"
          data-testid="survey-question"
        >
          <div class="flex items-center justify-between gap-2">
            <span class="text-sm font-medium text-fg">{{
              t('parents.surveys.form.question', { n: i + 1 })
            }}</span>
            <div class="flex">
              <button
                type="button"
                :class="iconBtn"
                :disabled="i === 0"
                :aria-label="t('parents.surveys.form.moveUp', { n: i + 1 })"
                data-testid="question-up"
                @click="move(i, -1)"
              >
                <ArrowUp class="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                :class="iconBtn"
                :disabled="i === questions.length - 1"
                :aria-label="t('parents.surveys.form.moveDown', { n: i + 1 })"
                data-testid="question-down"
                @click="move(i, 1)"
              >
                <ArrowDown class="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                :class="iconBtn"
                :aria-label="t('parents.surveys.form.removeQuestion', { n: i + 1 })"
                data-testid="question-remove"
                @click="removeQuestion(i)"
              >
                <Trash2 class="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
          <BaseInput
            v-model="q.text"
            :label="t('parents.surveys.form.questionText')"
            :maxlength="SURVEY_QUESTION_MAX"
            :error="errors[`text${i}`]"
            :disabled="onlyDeadline"
            data-testid="question-text"
          />
          <BaseSelect
            v-model="q.type"
            :label="t('parents.surveys.form.type')"
            :options="typeOptions"
            :disabled="onlyDeadline"
            data-testid="question-type"
          />
          <div v-if="isChoice(q.type)" class="space-y-2">
            <div class="text-xs font-medium text-fg-muted">
              {{ t('parents.surveys.form.options') }}
            </div>
            <div v-for="(_, j) in q.options" :key="j" class="flex items-center gap-1">
              <input
                v-model="q.options[j]"
                type="text"
                :maxlength="SURVEY_OPTION_MAX"
                :aria-label="t('parents.surveys.form.option', { n: j + 1 })"
                :class="areaClass"
                data-testid="question-option"
              />
              <button
                type="button"
                :class="iconBtn"
                :disabled="q.options.length <= 2"
                :aria-label="t('parents.surveys.form.removeOption', { n: j + 1 })"
                @click="q.options.splice(j, 1)"
              >
                <X class="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <BaseButton
              v-if="q.options.length < SURVEY_OPTIONS_MAX"
              variant="secondary"
              data-testid="option-add"
              @click="q.options.push('')"
            >
              <Plus class="h-4 w-4" aria-hidden="true" />
              {{ t('parents.surveys.form.addOption') }}
            </BaseButton>
            <p v-if="errors[`options${i}`]" class="text-xs text-danger" role="alert">
              {{ errors[`options${i}`] }}
            </p>
          </div>
          <label class="flex items-center gap-2 text-sm text-fg">
            <input v-model="q.required" type="checkbox" class="h-4 w-4" />
            {{ t('parents.surveys.form.required') }}
          </label>
        </div>
        <BaseButton
          v-if="questions.length < SURVEY_QUESTIONS_MAX"
          variant="secondary"
          data-testid="question-add"
          @click="addQuestion"
        >
          <Plus class="h-4 w-4" aria-hidden="true" /> {{ t('parents.surveys.form.addQuestion') }}
        </BaseButton>
      </fieldset>

      <p
        v-if="submitError"
        class="whitespace-pre-line rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger"
        role="alert"
        data-testid="survey-error"
      >
        {{ submitError }}
      </p>
    </form>
    <template #footer>
      <BaseButton variant="secondary" @click="emit('close')">
        {{ t('parents.surveys.form.cancel') }}
      </BaseButton>
      <BaseButton :loading="submitting" data-testid="survey-submit" @click="submit">
        {{ t(editing ? 'parents.surveys.form.save' : 'parents.surveys.form.saveDraft') }}
      </BaseButton>
    </template>
  </BaseModal>
</template>
