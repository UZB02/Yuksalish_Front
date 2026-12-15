<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { CheckCircle2, Download, FileSpreadsheet, UploadCloud } from 'lucide-vue-next'
import type { LeadImportRow } from '@/api/leads.api'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import BaseSwitch from '@/components/ui/BaseSwitch.vue'
import BaseTable, { type TableColumn } from '@/components/ui/BaseTable.vue'
import {
  LEAD_IMPORT_TONE,
  useLeadsImport,
  type LeadsImportWizard,
  type LeadsRowFilter,
} from '@/composables/useLeadsImport'
import { formatBytes } from '@/utils/importFile'

const LEADS_IMPORT_MAX_ROWS = 2000
/** Brauzer qotmasligi uchun jadvalda ko'rsatiladigan qatorlar soni (sonlar va filtr to'liq) */
const SHOWN_ROWS = 200

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: []; done: [] }>()

const { t, te } = useI18n()
const wizard: LeadsImportWizard = reactive(useLeadsImport())
const dragging = ref(false)

watch(
  () => props.open,
  (o) => {
    if (o) wizard.reset()
  },
)
watch(
  () => wizard.step,
  (s) => {
    if (s === 'result') emit('done')
  },
)

const stepIndex = computed(() => ['upload', 'preview', 'result'].indexOf(wizard.step) + 1)
const counts = computed(() => wizard.preview?.counts)

const cards = computed(() => {
  const c = counts.value
  if (!c) return []
  return [
    { key: 'total', value: c.total, tone: 'text-fg' },
    { key: 'new', value: c.new, tone: 'text-success' },
    { key: 'duplicate', value: c.duplicate, tone: 'text-primary-700' },
    { key: 'fileDuplicate', value: c.fileDuplicate, tone: 'text-fg-muted' },
    { key: 'error', value: c.error, tone: 'text-danger' },
  ]
})

const filters = computed<{ value: LeadsRowFilter; label: string }[]>(() => [
  { value: 'all', label: t('leadsImport.filter.all') },
  { value: 'new', label: t('leadsImport.filter.new') },
  { value: 'duplicate', label: t('leadsImport.filter.duplicate') },
  { value: 'fileDuplicate', label: t('leadsImport.filter.fileDuplicate') },
  { value: 'error', label: t('leadsImport.filter.error') },
])

const columns = computed<TableColumn[]>(() => [
  { key: 'row', label: t('import.row') },
  { key: 'child', label: t('leadsImport.col.child') },
  { key: 'phone', label: t('common.phone'), class: 'hidden sm:table-cell' },
  { key: 'grade', label: t('leadsImport.col.grade'), class: 'hidden md:table-cell' },
  { key: 'status', label: t('common.status') },
  { key: 'notes', label: t('import.problem') },
])
type ViewRow = LeadImportRow & { id: string }
const allRows = computed(() => wizard.filteredRows)
const rows = computed<ViewRow[]>(() =>
  allRows.value.slice(0, SHOWN_ROWS).map((r) => ({ ...r, id: String(r.row) })),
)

const gradeText = (g: number | null | undefined) =>
  g === null || g === undefined ? '-' : g === 0 ? t('leads.gradePrep') : t('leads.grade', { n: g })
const sourceText = (s?: string) => (s && te(`leads.sources.${s}`) ? t(`leads.sources.${s}`) : '')

function onPick(e: Event) {
  const el = e.target as HTMLInputElement
  wizard.selectFile(el.files?.[0] ?? null)
  el.value = ''
}
function onDrop(e: DragEvent) {
  dragging.value = false
  wizard.selectFile(e.dataTransfer?.files?.[0] ?? null)
}

const resultItems = computed(() => [
  { key: 'created', value: wizard.result?.created ?? 0, tone: 'text-success' },
  { key: 'skipped', value: wizard.result?.skipped ?? 0, tone: 'text-warning' },
  { key: 'errors', value: wizard.result?.errors ?? 0, tone: 'text-danger' },
])
</script>

<template>
  <BaseModal
    :open="open"
    :title="t(`leadsImport.title.${wizard.step}`)"
    :description="t('import.stepOf', { n: stepIndex })"
    size="xl"
    persistent
    @close="emit('close')"
  >
    <div v-if="wizard.step === 'upload'" class="space-y-5" data-testid="li-upload">
      <p class="rounded-lg bg-primary-50 px-3 py-2 text-sm text-primary-700">
        {{ t('leadsImport.note') }}
      </p>
      <section class="rounded-xl border border-border p-4">
        <h3 class="text-sm font-semibold text-fg">{{ t('import.step1') }}</h3>
        <p class="mt-1 text-sm text-fg-muted">{{ t('leadsImport.templateHint') }}</p>
        <BaseButton
          class="mt-3"
          size="sm"
          variant="secondary"
          data-testid="li-template"
          @click="wizard.downloadTemplate()"
        >
          <Download class="h-4 w-4" aria-hidden="true" /> {{ t('import.downloadTemplate') }}
        </BaseButton>
      </section>
      <section>
        <h3 class="mb-2 text-sm font-semibold text-fg">{{ t('import.step2') }}</h3>
        <label
          class="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors focus-within:ring-2 focus-within:ring-primary-500"
          :class="
            dragging ? 'border-primary-500 bg-primary-50' : 'border-border hover:bg-surface-muted'
          "
          @dragover.prevent="dragging = true"
          @dragleave.prevent="dragging = false"
          @drop.prevent="onDrop"
        >
          <input
            type="file"
            class="sr-only"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            :aria-label="t('import.chooseFile')"
            data-testid="li-file"
            @change="onPick"
          />
          <template v-if="wizard.file">
            <FileSpreadsheet class="h-8 w-8 text-success" aria-hidden="true" />
            <p class="text-sm font-medium text-fg">{{ wizard.file.name }}</p>
            <p class="text-[13px] text-fg-muted">{{ formatBytes(wizard.file.size) }}</p>
            <p class="text-[13px] text-primary-700">{{ t('import.changeFile') }}</p>
          </template>
          <template v-else>
            <UploadCloud class="h-8 w-8 text-fg-muted" aria-hidden="true" />
            <p class="text-sm font-medium text-fg">{{ t('import.dropHere') }}</p>
            <p class="text-[13px] text-fg-muted">
              {{ t('import.limits', { rows: LEADS_IMPORT_MAX_ROWS }) }}
            </p>
          </template>
        </label>
        <p v-if="wizard.fileError" class="mt-2 text-sm text-danger" role="alert">
          {{ wizard.fileError }}
        </p>
      </section>
      <div v-if="wizard.uploading" class="space-y-1">
        <div
          class="h-2 overflow-hidden rounded-full bg-surface-muted"
          role="progressbar"
          :aria-valuenow="wizard.progress"
          aria-valuemin="0"
          aria-valuemax="100"
          :aria-label="t('import.uploading')"
        >
          <div
            class="h-full rounded-full bg-primary-600 transition-all"
            :style="{ width: `${wizard.progress}%` }"
          />
        </div>
        <p class="text-[13px] text-fg-muted">
          {{
            wizard.progress < 100
              ? t('import.uploadingPercent', { p: wizard.progress })
              : t('import.checking')
          }}
        </p>
      </div>
    </div>

    <div v-else-if="wizard.step === 'preview'" class="space-y-4" data-testid="li-preview">
      <dl class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <div v-for="c in cards" :key="c.key" class="rounded-xl border border-border p-3">
          <dt class="text-[13px] text-fg-muted">{{ t(`leadsImport.summary.${c.key}`) }}</dt>
          <dd class="mt-1 text-2xl font-semibold" :class="c.tone" :data-testid="`li-card-${c.key}`">
            {{ c.value }}
          </dd>
        </div>
      </dl>
      <div class="rounded-xl border border-border p-3">
        <BaseSwitch
          :model-value="wizard.skipDuplicates"
          :label="t('leadsImport.skipDuplicates')"
          data-testid="li-skip"
          @update:model-value="wizard.skipDuplicates = $event"
        />
        <p class="mt-1 text-[13px] text-fg-muted">
          {{ t(wizard.skipDuplicates ? 'leadsImport.skipOn' : 'leadsImport.skipOff') }}
        </p>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          :aria-label="t('import.filter')"
          class="inline-flex flex-wrap rounded-lg border border-border p-0.5"
        >
          <button
            v-for="f in filters"
            :key="f.value"
            type="button"
            class="rounded-md px-3 py-1.5 text-sm transition-colors"
            :class="
              wizard.filter === f.value
                ? 'bg-primary-600 text-white'
                : 'text-fg-muted hover:text-fg'
            "
            :aria-pressed="wizard.filter === f.value"
            :data-testid="`li-filter-${f.value}`"
            @click="wizard.setFilter(f.value)"
          >
            {{ f.label }}
          </button>
        </div>
        <BaseButton
          v-if="counts && counts.error > 0"
          size="sm"
          variant="secondary"
          data-testid="li-errors-xlsx"
          @click="wizard.downloadErrors()"
        >
          <Download class="h-4 w-4" aria-hidden="true" /> {{ t('import.downloadErrors') }}
        </BaseButton>
      </div>
      <div class="max-h-72 overflow-auto rounded-xl border border-border">
        <BaseTable
          v-if="rows.length > 0"
          :columns="columns"
          :rows="rows"
          :caption="t('import.previewTable')"
        >
          <template #cell-child="{ row }">
            <span class="font-medium text-fg">{{ row.mapped.childFullName || '-' }}</span>
            <span v-if="row.mapped.contactName" class="block text-[13px] text-fg-muted">{{
              row.mapped.contactName
            }}</span>
          </template>
          <template #cell-phone="{ row }">{{ row.mapped.phone || '-' }}</template>
          <template #cell-grade="{ row }">
            {{ gradeText(row.mapped.targetGrade) }}
            <span v-if="sourceText(row.mapped.source)" class="block text-[13px] text-fg-muted">{{
              sourceText(row.mapped.source)
            }}</span>
          </template>
          <template #cell-status="{ row }">
            <BaseBadge :tone="LEAD_IMPORT_TONE[row.status]">{{
              t(`leadsImport.status.${row.status}`)
            }}</BaseBadge>
          </template>
          <template #cell-notes="{ row }">
            <ul v-if="row.errors.length" class="list-inside list-disc text-[13px] text-danger">
              <li v-for="(e, i) in row.errors" :key="`e${i}`">{{ e }}</li>
            </ul>
            <span v-else class="text-fg-muted">-</span>
          </template>
        </BaseTable>
        <p v-else class="p-6 text-center text-sm text-fg-muted">{{ t('import.noRows') }}</p>
      </div>
      <p
        v-if="allRows.length > SHOWN_ROWS"
        class="text-[13px] text-fg-muted"
        data-testid="li-truncated"
      >
        {{ t('leadsImport.truncated', { shown: SHOWN_ROWS, total: allRows.length }) }}
      </p>
      <p v-if="wizard.importableCount === 0" class="text-sm text-warning">
        {{ t('leadsImport.nothingToImport') }}
      </p>
    </div>

    <div v-else class="space-y-4" data-testid="li-result">
      <div class="text-center">
        <CheckCircle2 class="mx-auto h-12 w-12 text-success" aria-hidden="true" />
        <h3 class="mt-2 text-base font-semibold text-fg">{{ t('import.done') }}</h3>
      </div>
      <dl class="grid grid-cols-3 gap-3">
        <div
          v-for="i in resultItems"
          :key="i.key"
          class="rounded-xl border border-border p-3 text-center"
        >
          <dt class="text-[13px] text-fg-muted">{{ t(`leadsImport.result.${i.key}`) }}</dt>
          <dd
            class="mt-1 text-2xl font-semibold"
            :class="i.tone"
            :data-testid="`li-result-${i.key}`"
          >
            {{ i.value }}
          </dd>
        </div>
      </dl>
      <p class="text-sm text-fg-muted">{{ t('leadsImport.resultHint') }}</p>
      <BaseButton
        v-if="(wizard.result?.errors ?? 0) > 0"
        size="sm"
        variant="secondary"
        data-testid="li-result-errors-xlsx"
        @click="wizard.downloadErrors()"
      >
        <Download class="h-4 w-4" aria-hidden="true" /> {{ t('import.downloadErrors') }}
      </BaseButton>
    </div>

    <p
      v-if="wizard.error"
      class="mt-4 rounded-lg bg-danger-soft p-3 text-sm text-danger"
      role="alert"
      data-testid="li-error"
    >
      {{ wizard.error }}
    </p>

    <template #footer>
      <template v-if="wizard.step === 'upload'">
        <BaseButton variant="secondary" @click="emit('close')">{{ t('common.cancel') }}</BaseButton>
        <BaseButton
          :disabled="!wizard.file"
          :loading="wizard.uploading"
          data-testid="li-check"
          @click="wizard.upload()"
        >
          {{ t('import.check') }}
        </BaseButton>
      </template>
      <template v-else-if="wizard.step === 'preview'">
        <BaseButton variant="secondary" @click="wizard.backToUpload()">{{
          t('import.back')
        }}</BaseButton>
        <BaseButton
          :disabled="!wizard.canConfirm"
          :loading="wizard.confirming"
          data-testid="li-confirm"
          @click="wizard.confirm()"
        >
          {{ t('import.confirm', { n: wizard.importableCount }) }}
        </BaseButton>
      </template>
      <BaseButton v-else @click="emit('close')">{{ t('common.close') }}</BaseButton>
    </template>
  </BaseModal>
</template>
