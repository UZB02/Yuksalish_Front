<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { LeadInterview } from '@/api/leads.api'
import BaseButton from '@/components/ui/BaseButton.vue'
import type { LeadCriterionDef } from '@/stores/leadsSettings'
import { formatDate } from '@/utils/format'

/** Suhbat bloki (maket 4): mezonlar bo'yicha ballar, jami, izoh; "Baholash" tugmasi oynani ochadi */
const props = defineProps<{
  interview: LeadInterview | null
  criteria: LeadCriterionDef[]
  canManage: boolean
  closed: boolean
}>()
const emit = defineEmits<{ edit: [] }>()

const { t } = useI18n()
const rows = computed(() =>
  (props.interview?.scores ?? []).map((s) => ({
    key: s.key,
    title: props.criteria.find((c) => c.key === s.key)?.title ?? s.key,
    value: s.value,
  })),
)
const max = computed(() => rows.value.length * 5)
</script>

<template>
  <section class="rounded-xl border border-border bg-surface p-4" data-testid="interview-card">
    <div class="mb-2 flex items-center justify-between gap-2">
      <h2 class="text-sm font-semibold text-fg">{{ t('leads.interview.title') }}</h2>
      <span v-if="interview?.at" class="text-[13px] text-fg-muted">{{
        formatDate(interview.at)
      }}</span>
    </div>
    <template v-if="interview">
      <dl class="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm">
        <template v-for="r in rows" :key="r.key">
          <dt class="text-fg">{{ r.title }}</dt>
          <dd class="font-semibold text-fg" data-testid="interview-score">{{ r.value }}</dd>
        </template>
      </dl>
      <p class="mt-2 text-sm text-fg">
        <b data-testid="interview-total">{{ interview.total }} / {{ max }}</b>
        <span v-if="interview.comment" class="text-fg-muted"> · {{ interview.comment }}</span>
      </p>
    </template>
    <p v-else class="text-[13px] text-fg-muted">{{ t('leads.interview.none') }}</p>
    <BaseButton
      v-if="canManage && !closed"
      class="mt-3"
      size="sm"
      variant="secondary"
      data-testid="interview-edit"
      @click="emit('edit')"
    >
      {{ interview ? t('leads.interview.change') : t('leads.interview.rate') }}
    </BaseButton>
  </section>
</template>
