<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { InterviewPayload, LeadInterview } from '@/api/leads.api'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import type { LeadCriterionDef } from '@/stores/leadsSettings'
import { validateInterview } from '@/utils/leads'

/** Suhbatni baholash oynasi: har mezonga 1-5 ball + izoh */
const props = defineProps<{
  open: boolean
  leadName: string
  criteria: LeadCriterionDef[]
  interview: LeadInterview | null
  loading?: boolean
}>()
const emit = defineEmits<{ close: []; save: [payload: InterviewPayload] }>()

const { t } = useI18n()
const scores = reactive<Record<string, number | null>>({})
const comment = ref('')
const issue = ref<string>('')

watch(
  () => props.open,
  (o) => {
    if (!o) return
    for (const k of Object.keys(scores)) delete scores[k]
    for (const c of props.criteria) {
      scores[c.key] = props.interview?.scores.find((s) => s.key === c.key)?.value ?? null
    }
    comment.value = props.interview?.comment ?? ''
    issue.value = ''
  },
  { immediate: true },
)

const total = computed(() => props.criteria.reduce((sum, c) => sum + (scores[c.key] ?? 0), 0))

function submit() {
  const bad = validateInterview(props.criteria, scores)
  if (bad) {
    issue.value = t(bad === 'none' ? 'leads.interview.errNone' : 'leads.interview.errIncomplete')
    return
  }
  issue.value = ''
  emit('save', {
    scores: props.criteria.map((c) => ({ key: c.key, value: scores[c.key] as number })),
    comment: comment.value.trim(),
  })
}
</script>

<template>
  <BaseModal
    :open="open"
    :title="t('leads.interview.modalTitle')"
    :description="leadName"
    size="sm"
    @close="emit('close')"
  >
    <form id="interview-form" class="space-y-4" novalidate @submit.prevent="submit">
      <fieldset v-for="c in criteria" :key="c.key" class="flex items-center justify-between gap-3">
        <legend class="sr-only">{{ c.title }}</legend>
        <span class="text-sm text-fg" aria-hidden="true">{{ c.title }}</span>
        <div class="flex gap-1.5" role="radiogroup" :aria-label="c.title">
          <label
            v-for="n in 5"
            :key="n"
            class="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border text-sm font-semibold has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary-600"
            :class="
              scores[c.key] === n
                ? 'border-primary-600 bg-primary-600 text-white'
                : 'border-border bg-surface text-fg hover:bg-surface-muted'
            "
          >
            <input
              v-model="scores[c.key]"
              type="radio"
              :name="`crit-${c.key}`"
              :value="n"
              class="sr-only"
              :aria-label="`${c.title}: ${n}`"
              :data-testid="`score-${c.key}-${n}`"
            />
            {{ n }}
          </label>
        </div>
      </fieldset>
      <p class="text-sm text-fg">
        {{ t('leads.interview.total') }}: <b>{{ total }} / {{ criteria.length * 5 }}</b>
      </p>
      <div>
        <label for="interview-comment" class="mb-1.5 block text-sm font-medium text-fg">
          {{ t('leads.interview.comment') }}
        </label>
        <textarea
          id="interview-comment"
          v-model="comment"
          rows="2"
          maxlength="1000"
          class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-fg focus:border-primary-500"
        />
      </div>
      <p v-if="issue" class="text-[13px] text-danger" role="alert" data-testid="interview-error">
        {{ issue }}
      </p>
    </form>
    <template #footer>
      <BaseButton variant="secondary" :disabled="loading" @click="emit('close')">
        {{ t('common.cancel') }}
      </BaseButton>
      <BaseButton
        type="submit"
        form="interview-form"
        :loading="loading"
        data-testid="interview-save"
      >
        {{ t('common.save') }}
      </BaseButton>
    </template>
  </BaseModal>
</template>
