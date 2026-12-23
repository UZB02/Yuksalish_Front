<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute } from 'vue-router'
import PageHead from '@/components/PageHead.vue'
import StateBox from '@/components/StateBox.vue'
import { errKey } from '@/lib/errors'
import { ApiError, api, isNotFound } from '@/lib/http'
import type { Survey, SurveyQuestion } from '@/lib/types'
import { kids, loadSummary } from '@/stores/children'

const TEXT_MAX = 1000
const SCALE = [1, 2, 3, 4, 5]

const { t } = useI18n()
const route = useRoute()
const id = computed(() => String(route.params.id ?? ''))

const survey = ref<Survey | null>(null)
const loading = ref(true)
const notFound = ref(false)
const error = ref(false)
const linkId = ref('')
const sending = ref(false)
const sendError = ref('')
/** Hozirgina yuborildi: "Rahmat" holati */
const thanks = ref(false)

const choices = ref<Record<string, number[]>>({})
const scales = ref<Record<string, number>>({})
const texts = ref<Record<string, string>>({})
const invalid = ref<Record<string, boolean>>({})

function resetAnswers() {
  choices.value = {}
  scales.value = {}
  texts.value = {}
  invalid.value = {}
}

/** Javob berilmagan farzand: avval joriy tanlangani */
function pickChild() {
  const list = survey.value?.children ?? []
  const current = kids.children.find((c) => c.linkId === kids.currentId)?.linkId
  const next =
    list.find((c) => c.linkId === linkId.value && !c.answered) ??
    list.find((c) => c.linkId === current && !c.answered) ??
    list.find((c) => !c.answered) ??
    list[0]
  linkId.value = next?.linkId ?? ''
}

async function load(silent = false) {
  if (!silent) loading.value = true
  error.value = false
  notFound.value = false
  try {
    const fresh = await api<Survey>(`/parent/surveys/${id.value}`)
    // Savollar o'zgargan bo'lsa eski javoblar (variant indekslari) yaroqsiz
    if (JSON.stringify(fresh.questions) !== JSON.stringify(survey.value?.questions)) resetAnswers()
    survey.value = fresh
    pickChild()
  } catch (e) {
    survey.value = null
    if (isNotFound(e)) notFound.value = true
    else error.value = true
  } finally {
    loading.value = false
  }
}
onMounted(() => load())

const child = computed(() => survey.value?.children.find((c) => c.linkId === linkId.value) ?? null)
const answered = computed(() =>
  survey.value?.perChild ? (child.value?.answered ?? false) : (survey.value?.answered ?? false),
)
const ended = computed(() => survey.value?.state === 'ended')
const showForm = computed(() => !!survey.value && !thanks.value && !answered.value && !ended.value)
const childTabs = computed(() =>
  survey.value?.perChild && survey.value.children.length > 1 ? survey.value.children : [],
)
const remaining = computed(
  () => !!survey.value?.perChild && !ended.value && survey.value.children.some((c) => !c.answered),
)

function selectChild(next: string) {
  if (next === linkId.value) return
  linkId.value = next
  thanks.value = false
  sendError.value = ''
  resetAnswers()
}
function nextChild() {
  thanks.value = false
  resetAnswers()
  pickChild()
}

function toggle(q: SurveyQuestion, i: number) {
  const cur = choices.value[q.id] ?? []
  choices.value[q.id] =
    q.type === 'single' ? [i] : cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i]
  invalid.value[q.id] = false
}
function setScale(q: SurveyQuestion, n: number) {
  scales.value[q.id] = n
  invalid.value[q.id] = false
}

function answerOf(q: SurveyQuestion) {
  if (q.type === 'scale5') {
    const scale = scales.value[q.id]
    return scale ? { qid: q.id, scale } : null
  }
  if (q.type === 'text') {
    const text = (texts.value[q.id] ?? '').trim()
    return text ? { qid: q.id, text } : null
  }
  const choice = [...(choices.value[q.id] ?? [])].sort((a, b) => a - b)
  return choice.length ? { qid: q.id, choice } : null
}

async function submit() {
  const s = survey.value
  if (!s || sending.value) return
  sendError.value = ''
  const questions = s.questions ?? []
  const answers = questions.flatMap((q) => answerOf(q) ?? [])
  invalid.value = Object.fromEntries(questions.map((q) => [q.id, q.required && !answerOf(q)]))
  if (Object.values(invalid.value).some(Boolean)) {
    sendError.value = 'surveys.requiredError'
    return
  }
  if (!answers.length) {
    sendError.value = 'surveys.emptyError'
    return
  }
  sending.value = true
  try {
    await api(`/parent/surveys/${s.id}/responses`, {
      method: 'POST',
      body: { ...(s.perChild ? { linkId: linkId.value } : {}), answers },
    })
    survey.value = {
      ...s,
      answered: !s.perChild || s.children.every((c) => c.answered || c.linkId === linkId.value),
      children: s.children.map((c) =>
        !s.perChild || c.linkId === linkId.value ? { ...c, answered: true } : c,
      ),
    }
    thanks.value = true
    void loadSummary()
  } catch (e) {
    if (e instanceof ApiError && e.status === 409) {
      // takror, yopilgan yoki o'zgargan: holat serverdan qayta olinadi
      sendError.value = 'surveys.conflict'
      await load(true)
    } else if (e instanceof ApiError && e.status === 400) {
      sendError.value = 'surveys.invalid'
    } else {
      sendError.value = errKey(e)
    }
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <div class="space-y-4">
    <PageHead :title="survey?.title ?? t('surveys.title')" back no-bell />

    <StateBox
      :loading="loading"
      :error="error"
      :empty="notFound"
      :empty-text="t('surveys.notFound')"
      @retry="load()"
    >
      <div v-if="survey" class="space-y-4">
        <p
          v-if="survey.description"
          class="whitespace-pre-line text-sm text-fg-soft [overflow-wrap:anywhere]"
        >
          {{ survey.description }}
        </p>

        <div
          v-if="childTabs.length"
          class="flex flex-wrap gap-2"
          role="group"
          :aria-label="t('surveys.chooseChild')"
        >
          <button
            v-for="c in childTabs"
            :key="c.linkId"
            type="button"
            class="chip"
            :class="c.linkId === linkId ? 'chip-on' : ''"
            :aria-pressed="c.linkId === linkId"
            :data-testid="`survey-child-${c.linkId}`"
            @click="selectChild(c.linkId)"
          >
            <template v-if="c.answered">✓ </template>{{ c.fullName }} · {{ c.className }}
          </button>
        </div>

        <div v-if="thanks" class="card space-y-3 py-8 text-center" role="status">
          <p class="text-2xl font-bold" data-testid="survey-thanks">{{ t('surveys.thanks') }}</p>
          <p class="text-fg-soft">{{ t('surveys.thanksText') }}</p>
          <button
            v-if="remaining"
            type="button"
            class="btn-primary w-full"
            data-testid="survey-next-child"
            @click="nextChild"
          >
            {{ t('surveys.nextChild') }}
          </button>
          <RouterLink to="/surveys" class="btn-ghost w-full">{{ t('surveys.toList') }}</RouterLink>
        </div>
        <p
          v-else-if="answered"
          class="card py-8 text-center font-semibold text-brand"
          role="status"
          data-testid="survey-answered"
        >
          ✓ {{ t('surveys.alreadyAnswered') }}
        </p>
        <p
          v-else-if="ended"
          class="card py-8 text-center text-fg-soft"
          role="status"
          data-testid="survey-ended"
        >
          {{ t('surveys.ended') }}
        </p>

        <p v-if="sendError && !showForm && !thanks" class="err" role="alert">{{ t(sendError) }}</p>

        <form v-if="showForm" class="space-y-3" novalidate @submit.prevent="submit">
          <p class="rounded-xl bg-muted px-3 py-2 text-xs text-fg-soft" data-testid="survey-notice">
            <template v-if="survey.anonymous">🔒 {{ t('surveys.anonymousNotice') }} </template
            >{{ t('surveys.finalNotice') }}
          </p>

          <fieldset
            v-for="(q, n) in survey.questions ?? []"
            :key="`${linkId}-${q.id}`"
            class="card min-w-0"
            :class="invalid[q.id] ? 'border-bad' : ''"
            :aria-describedby="invalid[q.id] ? `err-${q.id}` : undefined"
            :data-testid="`survey-q-${q.id}`"
          >
            <legend class="sr-only">{{ q.text }}</legend>
            <p class="mb-2 text-sm font-semibold [overflow-wrap:anywhere]" aria-hidden="true">
              {{ n + 1 }}. {{ q.text }}
              <span v-if="q.required" class="text-bad">*</span>
            </p>

            <div v-if="q.type === 'single' || q.type === 'multi'" class="space-y-1.5">
              <label
                v-for="(o, i) in q.options"
                :key="i"
                class="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 text-sm"
                :class="
                  choices[q.id]?.includes(i) ? 'border-brand bg-brand/5' : 'border-line bg-surface'
                "
              >
                <input
                  :type="q.type === 'single' ? 'radio' : 'checkbox'"
                  :name="`q-${q.id}`"
                  :value="i"
                  :checked="choices[q.id]?.includes(i) ?? false"
                  class="h-4 w-4 shrink-0 accent-[rgb(var(--brand))]"
                  @change="toggle(q, i)"
                />
                <span class="min-w-0 [overflow-wrap:anywhere]">{{ o }}</span>
              </label>
            </div>

            <div v-else-if="q.type === 'scale5'">
              <div class="grid grid-cols-5 gap-1.5">
                <label
                  v-for="v in SCALE"
                  :key="v"
                  class="flex min-h-11 cursor-pointer items-center justify-center rounded-xl font-bold focus-within:ring-2 focus-within:ring-brand focus-within:ring-offset-2"
                  :class="scales[q.id] === v ? 'bg-brand text-brand-fg' : 'bg-muted'"
                >
                  <input
                    type="radio"
                    class="sr-only"
                    :name="`q-${q.id}`"
                    :value="v"
                    :checked="scales[q.id] === v"
                    @change="setScale(q, v)"
                  />
                  {{ v }}
                </label>
              </div>
              <div class="mt-1 flex justify-between text-[11px] text-fg-soft">
                <span>{{ t('surveys.scaleLow') }}</span>
                <span>{{ t('surveys.scaleHigh') }}</span>
              </div>
            </div>

            <template v-else>
              <textarea
                v-model="texts[q.id]"
                rows="3"
                :maxlength="TEXT_MAX"
                :aria-label="q.text"
                :placeholder="q.required ? '' : t('surveys.optional')"
                class="input py-2"
                @input="invalid[q.id] = false"
              />
              <p class="mt-1 text-right text-[11px] text-fg-soft" data-testid="survey-counter">
                {{ (texts[q.id] ?? '').length }} / {{ TEXT_MAX }}
              </p>
            </template>

            <p v-if="invalid[q.id]" :id="`err-${q.id}`" class="mt-1 text-xs text-bad">
              {{ t('surveys.required') }}
            </p>
          </fieldset>

          <p v-if="sendError" class="err" role="alert" data-testid="survey-error">
            {{ t(sendError) }}
          </p>
          <button
            type="submit"
            class="btn-primary w-full"
            :disabled="sending"
            data-testid="survey-submit"
          >
            {{ t('surveys.submit') }}
          </button>
        </form>
      </div>
    </StateBox>
  </div>
</template>
