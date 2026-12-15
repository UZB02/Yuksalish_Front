<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { LeadDocStatus, LeadDocumentState } from '@/api/leads.api'
import { LEAD_DOC_STATUSES } from '@/api/leads.api'
import type { LeadDocumentDef } from '@/stores/leadsSettings'
import { documentsSummary, statusOfDoc } from '@/utils/leads'

/** Hujjatlar bloki (maket 4): n/m, progress, har biri uchun holat menyusi. Faqat belgi: fayl yuklanmaydi. */
const props = defineProps<{
  defs: LeadDocumentDef[]
  docs: LeadDocumentState[]
  canManage: boolean
  /** Hozir saqlanayotgan hujjat kaliti */
  busyKey: string | null
}>()
const emit = defineEmits<{ set: [key: string, status: LeadDocStatus] }>()

const { t } = useI18n()
const summary = computed(() => documentsSummary(props.defs, props.docs))
const percent = computed(() =>
  summary.value.total ? Math.round((summary.value.received / summary.value.total) * 100) : 0,
)

const TONE: Record<LeadDocStatus, string> = {
  received: 'bg-success-soft text-success',
  pending: 'bg-warning-soft text-warning',
  not_needed: 'bg-surface-muted text-fg-muted',
}

function onChange(key: string, e: Event) {
  emit('set', key, (e.target as HTMLSelectElement).value as LeadDocStatus)
}
</script>

<template>
  <section class="rounded-xl border border-border bg-surface p-4" data-testid="docs-card">
    <div class="mb-2 flex items-center justify-between">
      <h2 class="text-sm font-semibold text-fg">{{ t('leads.docs.title') }}</h2>
      <span
        class="rounded-full bg-surface-muted px-2.5 py-0.5 text-[13px] font-medium text-fg-muted"
        data-testid="docs-count"
        >{{ summary.received }} / {{ summary.total }}</span
      >
    </div>
    <div
      class="mb-3 h-1.5 overflow-hidden rounded-full bg-surface-muted"
      role="progressbar"
      :aria-valuenow="percent"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-label="t('leads.docs.title')"
    >
      <div class="h-full rounded-full bg-success" :style="{ width: `${percent}%` }" />
    </div>
    <ul v-if="defs.length" class="space-y-1.5">
      <li
        v-for="d in defs"
        :key="d.key"
        class="flex items-center justify-between gap-3 text-sm"
        data-testid="doc-row"
      >
        <span class="min-w-0 text-fg">
          {{ d.title }}
          <span v-if="d.required" class="text-danger" :title="t('leads.docs.required')">*</span>
        </span>
        <select
          :value="statusOfDoc(docs, d.key)"
          :disabled="!canManage || busyKey === d.key"
          :aria-label="t('leads.docs.statusOf', { title: d.title })"
          class="h-8 shrink-0 cursor-pointer rounded-full border-0 px-2.5 text-[13px] font-medium disabled:cursor-default disabled:opacity-80"
          :class="TONE[statusOfDoc(docs, d.key)]"
          :data-testid="`doc-${d.key}`"
          @change="onChange(d.key, $event)"
        >
          <option v-for="s in LEAD_DOC_STATUSES" :key="s" :value="s">
            {{ t(`leads.docs.status.${s}`) }}
          </option>
        </select>
      </li>
    </ul>
    <p v-else class="text-[13px] text-fg-muted">{{ t('leads.docs.none') }}</p>
    <p class="mt-2 text-[13px] text-fg-muted">{{ t('leads.docs.note') }}</p>
  </section>
</template>
